// Camera + pose detection for the web app. Same props and same pose format as the native
// PoseCamera.js, so the session screens and analyzers don't know the difference.
// Everything runs in the browser. No video leaves the phone.
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import PoseOverlay from './PoseOverlay';
import { useKeepScreenOn } from '../web/useKeepScreenOn';
import { loadCadence } from '../web/cadenceAudio.web';

const VIDEO_STYLE = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };

export default function PoseCamera({
  facing = 'back',
  isActive = true,
  showSkeleton = true,
  skeletonColor,
  onPose,
  onStatus,
  style,
}) {
  const videoRef = useRef(null);
  const [pose, setPose] = useState(null);
  const [layout, setLayout] = useState(null);
  const onPoseRef = useRef(onPose);
  onPoseRef.current = onPose;
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;
  const screen = useWindowDimensions();
  const front = facing === 'front';

  useKeepScreenOn();

  useEffect(() => {
    if (!isActive) return undefined;
    let stopped = false;
    let stream = null;
    let timer = null;
    const video = videoRef.current;
    const report = (state, message) => { if (!stopped) onStatusRef.current?.({ state, message }); };

    (async () => {
      report('loading', 'Starting camera');
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch (e) {
        report(e.name === 'NotAllowedError' ? 'no_permission' : 'error', `Camera failed: ${e.message}`);
        return;
      }
      if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream;
      await video.play().catch(() => {}); // rejects if the screen closes first

      let estimate;
      try {
        report('loading', 'Loading AI model');
        const { loadPoseModel } = await import('./poseModel.web');
        [estimate] = await Promise.all([loadPoseModel(), loadCadence()]);
      } catch (e) {
        report('error', `AI form check failed to load: ${e.message}`);
        return;
      }
      report('ready', 'AI form check ready');

      const tick = async () => {
        if (stopped) return;
        const started = performance.now();
        try {
          if (video.readyState >= 2 && !document.hidden) {
            const p = await estimate(video, video.videoWidth, video.videoHeight);
            if (stopped) return;
            if (p) {
              // Match the native camera: front camera poses are mirrored, like the preview.
              if (front) p.keypoints.forEach((k) => { k.x = p.width - k.x; });
              const full = { ...p, t: Date.now(), mirrored: front };
              setPose(full);
              onPoseRef.current?.(full);
            }
          }
        } catch (e) {
          report('error', `Pose detection failed: ${e.message}`);
          return;
        }
        // Cap near 30 fps, and always yield so taps stay responsive.
        timer = setTimeout(tick, Math.max(4, 33 - (performance.now() - started)));
      };
      tick();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(t => t.stop());
      if (video) video.srcObject = null;
      setPose(null);
    };
  }, [front, isActive]);

  return (
    <View style={[StyleSheet.absoluteFill, style]} onLayout={e => setLayout(e.nativeEvent.layout)}>
      <video ref={videoRef} style={{ ...VIDEO_STYLE, transform: front ? 'scaleX(-1)' : 'none' }} playsInline muted />
      {showSkeleton && pose && layout && (
        <PoseOverlay pose={pose} viewWidth={layout.width} viewHeight={layout.height} color={skeletonColor} />
      )}
      {/* Web apps can't force landscape on iPhone, so ask for it. */}
      {screen.height > screen.width && (
        <View style={styles.rotateWrap} pointerEvents="none">
          <Text style={styles.rotate}>
            Turn your phone sideways. If the screen doesn't turn, switch off Portrait Orientation Lock in Control Center.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rotateWrap: { position: 'absolute', left: 24, right: 24, bottom: '24%', alignItems: 'center' },
  rotate: {
    color: '#FFFFFF', backgroundColor: 'rgba(0,0,0,0.8)', fontSize: 15, lineHeight: 21, textAlign: 'center',
    paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, maxWidth: 340, overflow: 'hidden',
  },
});
