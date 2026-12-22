// Push-up rep counter and form checker. Pure JS: feed it poses, it returns what happened.
//
// Camera setup it expects: phone in landscape, on the floor or a low stand, looking at the
// cadet from the SIDE, whole body in frame.
//
// A rep counts only if, between two lockouts, the cadet:
//   1. starts from the up position with arms locked out,
//   2. lowers until the upper arm is parallel to the ground (elbow ~90 deg),
//   3. keeps a straight body line (no sagging or piking hips, knees off the ground),
//   4. pushes back up to full lockout.

import { pickSide, sideJoints, angle, bodyLine, median } from './poseMath';

// Per-cadet calibration, learned from the first moments in a good up position, before any rep:
//   - hipBase: where this cadet's hip keypoint naturally sits relative to a straight line.
//     Body shape and clothing move the detected hip a little; this keeps a straight body
//     from reading as a sag or pike. Capped at maxHipBase so it can never excuse a real sag.
//   - upperArm: the cadet's upper-arm length in pixels, so the "upper arm parallel" depth
//     check uses a stable length instead of a per-frame one that shrinks when the arm turns.
//   - lockout: the elbow angle the camera reads for THIS cadet's straight arms (minus a
//     small margin), kept within lockoutMin..lockoutMax so bent arms never qualify.
// The depth standard is never loosened by calibration.

export const PUSHUP_RULES = {
  // MoveNet reads a fully locked-out arm as ~148-158 deg from the side (checked on real
  // footage), so lockout is personal: learned from the cadet's own up position.
  setupElbow: 145,        // arms straight enough to count as the up position before calibration
  lockoutMargin: 10,      // personal lockout = their straight-arm angle minus this (the same
                          // straight arm reads 150-163 deg over a set)...
  lockoutMin: 145,        // ...but never below this (calibration can't accept bent arms)
  lockoutMax: 152,        // ...or above this (hyper-extenders aren't held to a stricter bar)
  leaveTopMargin: 12,     // rep starts once the elbow bends this far below the lockout
  depthElbow: 100,        // bottom reached at or below this...
  upperArmParallel: 0.15, // ...or when shoulder is within 15% of the upper arm length of elbow height
  sagOffset: 0.09,        // hip more than 9% of body length below the shoulder-ankle line
  pikeOffset: 0.13,       // hip more than 13% above it
  kneeBent: 140,          // knee angle below this = knees on/near ground
  maxTilt: 40,            // body must be roughly horizontal to be in push-up position
  badFramesForBreak: 3,   // consecutive bad frames before a form break sticks to the rep
  setupHoldMs: 600,       // how long the up position must be held to be "ready"
  calibFrames: 8,         // frames in the up position used to learn the cadet's body
  maxHipBase: 0.04,       // calibration can shift the straight-body baseline by at most this
  lostMs: 1500,           // tracking lost this long cancels the rep in progress
};

export const NO_REP_MESSAGES = {
  depth:   'No rep. Go lower.',
  sag:     'No rep. Keep your hips up.',
  pike:    'No rep. Lower your hips.',
  knees:   'No rep. Knees off the ground.',
  lockout: 'No rep. Lock out your arms.',
};

export function createPushupAnalyzer(rules = PUSHUP_RULES) {
  let state = 'setup';          // setup | up | down
  let reps = 0;
  let noReps = 0;
  let readySince = null;
  let lastSeen = null;
  let reachedDepth = false;
  let minElbow = 180;
  let peakAfterDepth = 0;
  let badStreak = 0;
  let badKind = null;
  let repFault = null;
  let side = null;
  let outStreak = 0;
  let calib = { samples: [], hipBase: 0, upperArm: null, done: false };

  function resetRep() {
    reachedDepth = false;
    minElbow = 180;
    peakAfterDepth = 0;
    badStreak = 0;
    badKind = null;
    repFault = null;
  }

  function lockoutFor() {
    return calib.done ? calib.lockout : rules.setupElbow;
  }

  function evaluate(kps) {
    // Hysteresis on side choice so the skeleton doesn't flip between sides every frame.
    const best = pickSide(kps);
    if (side == null) side = best;
    else if (best !== side) {
      const s = sideJoints(kps, side);
      if (!s.shoulder || !s.elbow || !s.wrist) side = best;
    }
    const j = sideJoints(kps, side);
    if (!j.shoulder || !j.elbow || !j.wrist) return null;
    const line = bodyLine(j);
    if (!line) return null;

    const elbow = angle(j.shoulder, j.elbow, j.wrist);
    const rawUpperArm = Math.hypot(j.shoulder.x - j.elbow.x, j.shoulder.y - j.elbow.y) || 1;
    const upperArm = calib.done ? Math.max(calib.upperArm, rawUpperArm) : rawUpperArm;
    const hipOffset = line.hipOffset - calib.hipBase;
    // Positive when shoulder is above elbow. Near zero (or negative) = upper arm parallel.
    const shoulderAboveElbow = (j.elbow.y - j.shoulder.y) / upperArm;

    let fault = null;
    if (hipOffset > rules.sagOffset) fault = 'sag';
    else if (hipOffset < -rules.pikeOffset) fault = 'pike';
    else if (line.kneeAngle != null && line.kneeAngle < rules.kneeBent) fault = 'knees';

    return {
      side, elbow, shoulderAboveElbow, fault, rawUpperArm,
      hipOffset, rawHipOffset: line.hipOffset, tilt: line.tilt,
      inPosition: line.tilt <= rules.maxTilt,
      atDepth: elbow <= rules.depthElbow || shoulderAboveElbow <= rules.upperArmParallel,
      lockedOut: elbow >= lockoutFor(),
      joints: j, bodyLen: line.length, kneeAngle: line.kneeAngle,
    };
  }

  return {
    get reps() { return reps; },
    get noReps() { return noReps; },
    get state() { return state; },
    get lockout() { return lockoutFor(); },
    get calibration() {
      const { samples, ...rest } = calib;
      return rest;
    },
    reset() {
      state = 'setup'; reps = 0; noReps = 0; readySince = null; lastSeen = null; side = null;
      calib = { samples: [], hipBase: 0, upperArm: null, done: false };
      resetRep();
    },

    // Returns { status, cue, event, metrics }.
    //   status: 'lost' | 'setup' | 'ready' | 'moving'
    //   cue:    short text for the screen
    //   event:  null | { type: 'rep', count } | { type: 'no_rep', reason, message }
    push(pose) {
      const t = pose.t;
      const m = evaluate(pose.keypoints);

      if (!m) {
        if (state === 'down' && lastSeen != null && t - lastSeen > rules.lostMs) {
          state = 'setup'; readySince = null; resetRep();
        }
        return { status: 'lost', cue: 'MOVE INTO FRAME (SIDE VIEW)', event: null, metrics: null };
      }
      lastSeen = t;

      if (state === 'setup') {
        if (m.inPosition && m.lockedOut && !m.fault) {
          if (readySince == null) readySince = t;
          if (!calib.done) {
            calib.samples.push({
              elbow: m.elbow, hip: m.rawHipOffset, arm: m.rawUpperArm, len: m.bodyLen,
              wristY: m.joints.wrist.y, ankleY: (m.joints.ankle || m.joints.knee).y,
            });
          }
          const enough = calib.done || calib.samples.length >= rules.calibFrames;
          if (t - readySince >= rules.setupHoldMs && enough) {
            if (!calib.done) {
              const hb = median(calib.samples.map(c => c.hip));
              calib.hipBase = Math.max(-rules.maxHipBase, Math.min(rules.maxHipBase, hb));
              calib.upperArm = median(calib.samples.map(c => c.arm));
              calib.bodyLen = median(calib.samples.map(c => c.len));
              const top = median(calib.samples.map(c => c.elbow));
              calib.lockout = Math.max(rules.lockoutMin, Math.min(rules.lockoutMax, top - rules.lockoutMargin));
              calib.wristY = median(calib.samples.map(c => c.wristY));
              calib.ankleY = median(calib.samples.map(c => c.ankleY));
              calib.done = true;
            }
            state = 'up'; resetRep();
          }
        } else {
          readySince = null;
          if (!calib.done) calib.samples = [];
        }
        let cue = 'GET IN THE UP POSITION';
        if (!m.inPosition) cue = 'GET IN PUSH-UP POSITION';
        else if (m.fault === 'sag') cue = 'HIPS UP - STRAIGHT BODY';
        else if (m.fault === 'pike') cue = 'HIPS DOWN - STRAIGHT BODY';
        else if (m.fault === 'knees') cue = 'KNEES OFF THE GROUND';
        else if (!m.lockedOut) cue = 'LOCK OUT YOUR ARMS';
        return { status: state === 'up' ? 'ready' : 'setup', cue: state === 'up' ? 'READY' : cue, event: null, metrics: m };
      }

      if (state === 'up') {
        if (m.elbow < lockoutFor() - rules.leaveTopMargin) {
          state = 'down';
          resetRep();
        } else {
          return { status: 'ready', cue: 'DOWN', event: null, metrics: m };
        }
      }

      // state === 'down': track the rep until the next lockout.
      // Left push-up position (standing up, kneeling to rest): drop the rep without a call.
      outStreak = m.inPosition ? 0 : outStreak + 1;
      if (outStreak >= 3) {
        state = 'setup'; readySince = null; outStreak = 0; resetRep();
        return { status: 'setup', cue: 'GET IN PUSH-UP POSITION', event: null, metrics: m };
      }
      minElbow = Math.min(minElbow, m.elbow);
      if (m.atDepth) reachedDepth = true;
      if (reachedDepth) peakAfterDepth = Math.max(peakAfterDepth, m.elbow);

      if (m.fault) {
        badStreak = badKind === m.fault ? badStreak + 1 : 1;
        badKind = m.fault;
        if (badStreak >= rules.badFramesForBreak && !repFault) repFault = m.fault;
      } else {
        badStreak = 0; badKind = null;
      }

      // Came partway up after reaching depth and went back down without locking out.
      if (reachedDepth && peakAfterDepth >= rules.depthElbow + 30 && m.elbow <= peakAfterDepth - 25) {
        noReps++;
        const reason = repFault || 'lockout';
        resetRep();
        reachedDepth = m.atDepth;
        return { status: 'moving', cue: 'NO REP', event: { type: 'no_rep', reason, message: NO_REP_MESSAGES[reason] }, metrics: m };
      }

      if (m.lockedOut) {
        state = 'up';
        let event;
        if (repFault) {
          noReps++;
          event = { type: 'no_rep', reason: repFault, message: NO_REP_MESSAGES[repFault] };
        } else if (!reachedDepth) {
          noReps++;
          event = { type: 'no_rep', reason: 'depth', message: NO_REP_MESSAGES.depth };
        } else {
          reps++;
          event = { type: 'rep', count: reps };
        }
        resetRep();
        return { status: 'ready', cue: event.type === 'rep' ? String(reps) : 'NO REP', event, metrics: m };
      }

      let cue = reachedDepth ? 'UP' : 'LOWER';
      if (m.fault === 'sag') cue = 'HIPS UP';
      else if (m.fault === 'pike') cue = 'HIPS DOWN';
      else if (m.fault === 'knees') cue = 'KNEES UP';
      return { status: 'moving', cue, event: null, metrics: m };
    },
  };
}
