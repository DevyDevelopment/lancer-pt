// "Can we start?" check, run before a push-up or plank test is allowed to begin.
// Pure JS so it can be tested in Node.
//
// It answers two questions and returns the first thing the cadet needs to fix:
//   1. Is the phone held the right way? (landscape, standing up, not lying flat)
//   2. Can the camera see the whole person, from the side, at a usable size?
// The test may start once everything has been OK for holdMs in a row.

import { ok, sideJoints, pickSide, dist, tiltFromHorizontal } from './poseMath';

export const SETUP_RULES = {
  holdMs: 1000,
  edgeMargin: 0.02,     // joints this close to the frame edge count as cut off
  minBodyFrac: 0.30,    // shoulder-to-ankle must span 30% of the frame width
  maxBodyFrac: 0.95,    // ...but not be cut off by being too close
  frontalShoulders: 0.6, // shoulder width / torso length above this = facing the camera, not side-on
  minGravity: 0.75,     // how much of gravity must lie along the phone's long edge for "landscape"
  maxBodyTilt: 40,      // shoulder-to-ankle line must be roughly flat (down in position), not standing
};

// Phone orientation from the accelerometer (units of g, device axes).
// x: along the long edge when held in landscape, y: along the short edge, z: out of the screen.
export function phoneOrientation(acc, rules = SETUP_RULES) {
  if (!acc) return 'unknown';
  const { x, y, z } = acc;
  const g = Math.hypot(x, y, z) || 1;
  if (Math.abs(z) / g > 0.8) return 'flat';
  if (Math.abs(x) / g >= rules.minGravity) return 'landscape';
  if (Math.abs(y) / g >= rules.minGravity) return 'portrait';
  return 'tilted';
}

const ORIENTATION_HINTS = {
  portrait: 'TURN YOUR PHONE SIDEWAYS',
  flat: 'STAND YOUR PHONE UP ON ITS SIDE',
  tilted: 'STRAIGHTEN YOUR PHONE',
};

// Returns { ok, issue, hint }.
export function checkSetup(pose, orientation, rules = SETUP_RULES) {
  if (ORIENTATION_HINTS[orientation]) {
    return { ok: false, issue: 'orientation', hint: ORIENTATION_HINTS[orientation] };
  }
  if (!pose) return { ok: false, issue: 'no_person', hint: 'GET IN FRAME' };

  const { keypoints: k, width: W, height: H } = pose;
  if (W && H && H > W) return { ok: false, issue: 'orientation', hint: 'TURN YOUR PHONE SIDEWAYS' };

  const seen = k.filter(p => ok(p)).length;
  if (seen < 5) return { ok: false, issue: 'no_person', hint: 'GET IN FRAME - WHOLE BODY, SIDE VIEW' };

  const j = sideJoints(k, pickSide(k));
  const inside = p => p && p.x > W * rules.edgeMargin && p.x < W * (1 - rules.edgeMargin)
    && p.y > H * rules.edgeMargin && p.y < H * (1 - rules.edgeMargin);

  const feet = j.ankle || j.knee;
  if (!feet || !inside(feet)) return { ok: false, issue: 'feet', hint: "MOVE BACK - I CAN'T SEE YOUR FEET" };
  if (!j.shoulder || !inside(j.shoulder) || !(ok(k[0]) || j.ear)) {
    return { ok: false, issue: 'head', hint: "MOVE BACK - I CAN'T SEE YOUR HEAD" };
  }
  if (!j.hip) return { ok: false, issue: 'hips', hint: "I CAN'T SEE YOUR HIPS" };
  if (!j.elbow || !j.wrist || !inside(j.wrist)) return { ok: false, issue: 'arms', hint: "I CAN'T SEE YOUR ARMS" };

  const span = Math.abs(feet.x - j.shoulder.x) / W;
  const reach = dist(feet, j.shoulder) / W;
  if (reach < rules.minBodyFrac) return { ok: false, issue: 'far', hint: 'MOVE CLOSER TO THE PHONE' };
  if (span > rules.maxBodyFrac) return { ok: false, issue: 'close', hint: 'MOVE BACK A LITTLE' };

  // Side-on check: from the side both shoulders line up; facing the camera they're far apart.
  const ls = k[5], rs = k[6];
  const torso = dist(j.shoulder, j.hip) || 1;
  if (ok(ls) && ok(rs) && dist(ls, rs) / torso > rules.frontalShoulders) {
    return { ok: false, issue: 'facing', hint: 'TURN SO THE CAMERA SEES YOUR SIDE' };
  }
  // Must be down in position (body roughly horizontal). A standing or lunging person can
  // otherwise pass every framing check.
  if (tiltFromHorizontal(j.shoulder, feet) > rules.maxBodyTilt) {
    return { ok: false, issue: 'not_down', hint: 'GET DOWN INTO POSITION' };
  }
  return { ok: true, issue: null, hint: 'GOOD - CAMERA CAN SEE YOU' };
}

// Debounces checkSetup over time: ready only after holdMs of continuous OK.
export function createSetupGate(rules = SETUP_RULES) {
  let okSince = null;
  return {
    reset() { okSince = null; },
    push(pose, orientation, t) {
      const r = checkSetup(pose, orientation, rules);
      if (!r.ok) { okSince = null; return { ...r, ready: false, progress: 0 }; }
      if (okSince == null) okSince = t;
      const progress = Math.min(1, (t - okSince) / rules.holdMs);
      return { ...r, ready: progress >= 1, progress };
    },
  };
}
