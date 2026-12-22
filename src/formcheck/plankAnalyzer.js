// Forearm plank form checker. Pure JS: feed it poses, it tells the screen whether the
// cadet is holding good form right now and when to warn or end the event.
//
// Camera setup it expects: phone in landscape, on the floor, looking at the cadet from the
// SIDE, whole body in frame.
//
// Rules (matching the app's existing plank rules: one warning, the second break ends it):
//   - Good form: straight line from shoulder through hip to ankle, body roughly level,
//     resting on the forearms (elbows under the shoulders), knees off the ground.
//   - A form break has to last breakMs before it counts, so a wobble isn't a warning.
//   - The timer only runs while form is good.
//   - Hips or knees down on the ground for downMs ends the event.
//   - Not fixing the problem within correctMs of the warning ends the event (Ch. 6, 7b).

import { pickSide, sideJoints, bodyLine, median } from './poseMath';

// Calibration: during the first calibMs of good form, learn where this cadet's hip keypoint
// sits relative to a straight line (body shape and clothing shift it slightly), capped at
// maxHipBase so it can never hide a real sag or pike.

export const PLANK_RULES = {
  sagOffset: 0.08,
  pikeOffset: 0.12,
  kneeBent: 145,
  maxTilt: 35,
  hipsOnGround: 0.02,   // hip down at elbow height = lying on the ground. (A sag is handled as a
                        // form break with a warning, since a sagging hip and a resting hip look alike.)
  breakMs: 1000,
  pauseMs: 250,         // brief debounce before the timer pauses
  recoverMs: 1500,      // must hold good form this long before a new break can count
  downMs: 1500,
  maxWarnings: 1,
  correctMs: 3000,      // after the warning, the cadet has this long to fix it (Ch. 6, 7b)
  calibMs: 1000,        // first second of good form is used to learn the cadet's straight line
  maxHipBase: 0.03,     // calibration can shift the baseline by at most this
};

export const PLANK_MESSAGES = {
  sag:   'Hips are dropping. Squeeze your core.',
  pike:  'Lower your hips. Straight line.',
  knees: 'Knees off the ground.',
  level: 'Get your body level.',
};

const CUES = {
  sag: 'HIPS UP', pike: 'HIPS DOWN', knees: 'KNEES UP', level: 'GET LEVEL',
};

export function createPlankAnalyzer(rules = PLANK_RULES) {
  let started = false;      // first good-form frame seen
  let badSince = null;
  let badKind = null;
  let goodSince = null;
  let downSince = null;
  let warnings = 0;
  let breakCounted = false; // current break already produced a warning
  let side = null;
  let calib = { samples: [], hipBase: 0, done: false, since: null };

  function evaluate(kps) {
    const best = pickSide(kps);
    if (side == null) side = best;
    else if (best !== side) {
      const s = sideJoints(kps, side);
      if (!s.shoulder || !s.hip) side = best;
    }
    const j = sideJoints(kps, side);
    if (!j.shoulder || !j.hip || !j.elbow) return null;
    const line = bodyLine(j);
    if (!line) return null;

    const hipOffset = line.hipOffset - calib.hipBase;
    const hipsDown = (j.elbow.y - j.hip.y) / (line.length || 1) < rules.hipsOnGround;
    let fault = null;
    if (line.tilt > rules.maxTilt) fault = 'level';
    else if (line.kneeAngle != null && line.kneeAngle < rules.kneeBent) fault = 'knees';
    else if (hipOffset > rules.sagOffset) fault = 'sag';
    else if (hipOffset < -rules.pikeOffset) fault = 'pike';
    return { side, fault, hipsDown, hipOffset, rawHipOffset: line.hipOffset, tilt: line.tilt, kneeAngle: line.kneeAngle };
  }

  return {
    get warnings() { return warnings; },
    get calibration() { return { done: calib.done, hipBase: calib.hipBase }; },
    reset() {
      calib = { samples: [], hipBase: 0, done: false, since: null };
      started = false; badSince = null; badKind = null; goodSince = null;
      downSince = null; warnings = 0; breakCounted = false; side = null;
    },

    // Returns { status, timing, cue, event, metrics }.
    //   status: 'lost' | 'setup' | 'good' | 'bad'
    //   timing: whether the good-form timer should run for this frame
    //   event:  null | { type: 'warning', count, reason, message } | { type: 'end', reason }
    push(pose) {
      const t = pose.t;
      const m = evaluate(pose.keypoints);
      if (!m) {
        badSince = null;
        return { status: 'lost', timing: false, cue: 'MOVE INTO FRAME (SIDE VIEW)', event: null, metrics: null };
      }

      if (!started) {
        if (!m.fault && !m.hipsDown) {
          started = true;
          goodSince = t;
          return { status: 'good', timing: true, cue: 'GOOD FORM - HOLD IT', event: null, metrics: m };
        }
        const cue = m.hipsDown ? 'GET INTO YOUR PLANK' : (CUES[m.fault] || 'GET INTO YOUR PLANK');
        return { status: 'setup', timing: false, cue, event: null, metrics: m };
      }

      // Resting on the ground ends the event.
      if (m.hipsDown || m.fault === 'knees') {
        if (downSince == null) downSince = t;
        if (t - downSince >= rules.downMs) {
          return { status: 'bad', timing: false, cue: 'BODY DOWN', event: { type: 'end', reason: 'body_down' }, metrics: m };
        }
      } else {
        downSince = null;
      }

      if (!m.fault && !m.hipsDown) {
        if (!calib.done) {
          if (calib.since == null) calib.since = t;
          calib.samples.push(m.rawHipOffset);
          if (t - calib.since >= rules.calibMs && calib.samples.length >= 5) {
            const hb = median(calib.samples);
            calib.hipBase = Math.max(-rules.maxHipBase, Math.min(rules.maxHipBase, hb));
            calib.done = true;
          }
        }
        if (badSince != null) { goodSince = t; }
        badSince = null; badKind = null;
        if (breakCounted && goodSince != null && t - goodSince >= rules.recoverMs) breakCounted = false;
        return { status: 'good', timing: true, cue: 'GOOD FORM - HOLD IT', event: null, metrics: m };
      }

      if (!calib.done) { calib.samples = []; calib.since = null; }
      const kind = m.hipsDown ? 'sag' : m.fault;
      if (badSince == null || badKind !== kind) {
        if (badSince == null) badSince = t;
        badKind = kind;
      }
      const badFor = t - badSince;
      let event = null;
      if (badFor >= rules.breakMs && !breakCounted) {
        breakCounted = true;
        warnings++;
        event = warnings > rules.maxWarnings
          ? { type: 'end', reason: 'form_break' }
          : { type: 'warning', count: warnings, reason: kind, message: PLANK_MESSAGES[kind] };
      }
      // Debounce so one noisy frame doesn't stop the clock.
      if (!event && breakCounted && warnings <= rules.maxWarnings && badFor >= rules.breakMs + rules.correctMs) {
        warnings++;
        event = { type: 'end', reason: 'form_break' };
      }
      const timing = badFor < rules.pauseMs;
      return { status: 'bad', timing, cue: CUES[kind] || 'FIX YOUR FORM', event, metrics: m };
    },
  };
}
