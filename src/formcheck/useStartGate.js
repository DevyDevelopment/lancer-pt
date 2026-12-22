// Start gate for the push-up and plank session screens.
//
// Usage in a session screen:
//   const gate = useStartGate(aiState);
//   // in handlePose (before the session starts): gate.feed(pose);
//   // START button: disabled={!gate.canStart}; show gate.hint while !gate.canStart
//   // if gate.showManualOption: offer "COUNT MANUALLY INSTEAD" -> gate.startManual()
//   //   then start the session with AI counting off (same path as when the AI can't load).
//
// Never locks anyone out: if the AI isn't running (load error, web, no permission) START is
// always allowed, and after manualAfterMs of not passing the check a manual option appears.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createSetupGate } from './setupCheck';
import usePhoneOrientation from './usePhoneOrientation';

export default function useStartGate(aiState, { manualAfterMs = 20000 } = {}) {
  const orientation = usePhoneOrientation(true);
  const orientationRef = useRef(orientation);
  orientationRef.current = orientation;
  const gateRef = useRef(createSetupGate());
  const lastPoseAt = useRef(0);
  const [result, setResult] = useState({ ready: false, hint: 'GET IN FRAME', progress: 0, issue: 'no_person' });
  const [manual, setManual] = useState(false);
  const [waitedLong, setWaitedLong] = useState(false);
  const aiOn = aiState === 'ready';

  const feed = useCallback((pose) => {
    lastPoseAt.current = Date.now();
    const r = gateRef.current.push(pose, orientationRef.current, Date.now());
    setResult(prev => (prev.ready === r.ready && prev.hint === r.hint && Math.abs(prev.progress - r.progress) < 0.1 ? prev : r));
  }, []);

  // Orientation changes should update the hint even if no new pose arrives.
  useEffect(() => {
    if (!aiOn) return;
    if (Date.now() - lastPoseAt.current > 500) {
      setResult(gateRef.current.push(null, orientation, Date.now()));
    }
  }, [orientation, aiOn]);

  // After a while without passing, offer manual counting so nobody gets stuck.
  useEffect(() => {
    if (!aiOn || result.ready) { setWaitedLong(false); return undefined; }
    const id = setTimeout(() => setWaitedLong(true), manualAfterMs);
    return () => clearTimeout(id);
  }, [aiOn, result.ready, manualAfterMs]);

  const startManual = useCallback(() => setManual(true), []);
  const reset = useCallback(() => { gateRef.current.reset(); setManual(false); }, []);

  return {
    feed,
    reset,
    orientation,
    ready: result.ready,
    hint: aiOn ? result.hint : null,
    issue: result.issue,
    progress: result.progress,
    canStart: !aiOn || result.ready || manual,
    manual,                       // true = cadet chose manual counting for this session
    showManualOption: aiOn && waitedLong && !result.ready && !manual,
    startManual,
  };
}
