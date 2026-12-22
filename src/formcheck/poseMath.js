// Pure geometry helpers for MoveNet poses. No React Native imports, so they can be unit tested in Node.
//
// A pose is { keypoints: Array<{ x, y, score }>, width, height, t } where x/y are in
// frame pixels (y grows downward, i.e. with gravity, because frames are rotated upright).

export const KP = {
  nose: 0, leftEye: 1, rightEye: 2, leftEar: 3, rightEar: 4,
  leftShoulder: 5, rightShoulder: 6, leftElbow: 7, rightElbow: 8,
  leftWrist: 9, rightWrist: 10, leftHip: 11, rightHip: 12,
  leftKnee: 13, rightKnee: 14, leftAnkle: 15, rightAnkle: 16,
};

export const SKELETON = [
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10], [5, 11], [6, 12],
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [0, 5], [0, 6],
];

export const MIN_SCORE = 0.3;

const SIDES = {
  left:  { shoulder: 5, elbow: 7, wrist: 9, hip: 11, knee: 13, ankle: 15, ear: 3 },
  right: { shoulder: 6, elbow: 8, wrist: 10, hip: 12, knee: 14, ankle: 16, ear: 4 },
};

export function ok(p, min = MIN_SCORE) {
  return !!p && p.score >= min;
}

// Angle ABC in degrees, 0..180.
export function angle(a, b, c) {
  const abx = a.x - b.x, aby = a.y - b.y;
  const cbx = c.x - b.x, cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
  if (mag === 0) return 180;
  const cos = Math.max(-1, Math.min(1, dot / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function median(xs) {
  if (!xs.length) return 0;
  const a = [...xs].sort((p, q) => p - q);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Tilt of the line a->b from horizontal, 0..90 degrees.
export function tiltFromHorizontal(a, b) {
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

// How far `p` sits below (+) or above (-) the line a->b, as a fraction of |ab|.
// "Below" means further along +y (toward the floor).
export function offsetFromLine(a, b, p) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return 0;
  // Perpendicular distance with sign, then orient the sign so + is toward the floor.
  const cross = (dx * (p.y - a.y) - dy * (p.x - a.x)) / len;
  const sign = dx >= 0 ? 1 : -1;
  return (cross * sign) / len;
}

// Pick the body side the camera sees best (the one with higher keypoint confidence).
export function pickSide(kps) {
  const score = s => {
    const j = SIDES[s];
    return [j.shoulder, j.elbow, j.wrist, j.hip, j.knee, j.ankle]
      .reduce((sum, i) => sum + (kps[i]?.score || 0), 0);
  };
  return score('left') >= score('right') ? 'left' : 'right';
}

// Pull the joints of one side out of a pose. Joints below the confidence bar are null.
export function sideJoints(kps, side) {
  const j = SIDES[side];
  const get = i => (ok(kps[i]) ? kps[i] : null);
  return {
    shoulder: get(j.shoulder), elbow: get(j.elbow), wrist: get(j.wrist),
    hip: get(j.hip), knee: get(j.knee), ankle: get(j.ankle), ear: get(j.ear),
  };
}

// Exponential smoothing of keypoints with confidence gating, so the joints don't jitter
// and a single bad frame can't flip a rep. Returns a new keypoint array.
export function createSmoother(alpha = 0.55) {
  let prev = null;
  return {
    reset() { prev = null; },
    push(kps) {
      if (!prev) { prev = kps.map(k => ({ ...k })); return prev; }
      prev = kps.map((k, i) => {
        const p = prev[i];
        if (!ok(k)) return { ...p, score: Math.min(p.score, k.score) * 0.9 + k.score * 0.1 };
        if (!ok(p)) return { ...k };
        return {
          x: p.x + alpha * (k.x - p.x),
          y: p.y + alpha * (k.y - p.y),
          score: k.score,
        };
      });
      return prev;
    },
  };
}

// Shared body-line check for push-ups and planks.
// Returns null if the needed joints aren't visible, otherwise metrics in degrees/fractions.
export function bodyLine(j) {
  const foot = j.ankle || j.knee;
  if (!j.shoulder || !j.hip || !foot) return null;
  return {
    hipOffset: offsetFromLine(j.shoulder, foot, j.hip), // + sag, - pike
    lineAngle: angle(j.shoulder, j.hip, foot),          // 180 = straight
    tilt: tiltFromHorizontal(j.shoulder, foot),         // 0 = flat
    kneeAngle: j.ankle && j.knee ? angle(j.hip, j.knee, j.ankle) : null,
    length: dist(j.shoulder, foot),
    usedAnkle: !!j.ankle,
  };
}
