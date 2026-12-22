// Judges a push-up test against the cadence recording, following JROTC Chapter 6 (4-5):
//   - Cadets start DOWN. The first "UP" is rep 1 (must reach a locked-out, straight-body up position).
//   - Each "DOWN" ... "UP" after that is one rep: lower until the upper arms are parallel
//     (elbow ~90 deg), then lock out on "UP". Only one rep can count per "UP" call.
//   - A bad rep isn't counted and gets a short comment ("Must go lower", ...).
//   - The test ends the first time the cadet breaks the cadence (makes no attempt on a call),
//     if knees, abdomen or arms touch the ground, or if hands or feet come off the ground.
//
// A wrong "end" call ruins someone's test, so every ending needs strong evidence: good
// tracking for most of the window, clear numbers, and the problem held for a while. When the
// camera isn't sure, the judge says nothing and keeps going.
//
// Feed it with push(tAudioMs, metrics) where metrics come from the push-up analyzer
// (null when the cadet isn't tracked) and calibration from analyzer.calibration.

export const CADENCE_RULES = {
  windowEarlyMs: 600,     // a cycle opens this long before its DOWN call
  upLateMs: 1300,         // lockout may come this long after the UP call
  minTracked: 0.7,        // fraction of a cycle's frames that must be tracked to judge a break
  noAttemptRange: 20,     // elbow moved less than this many degrees over a whole cycle = no attempt
  touchMs: 700,           // ground contact / lift-off must be held this long
  kneeFloor: 0.05,        // knee within 5% of body length of the floor line = touching
  hipFloor: 0.06,         // hip within 6% of body length of the floor line = abdomen down
  elbowFloor: 0.05,       // elbow within 5% = forearm/arm on the ground
  liftFrac: 0.10,         // wrist/ankle risen 10% of body length above where it was = lifted
  minScore: 0.5,          // joints used for an ending must be at least this confident
  badFrames: 3,
};

export const COMMENTS = {
  depth: 'Must go lower.',
  lockout: 'Come all the way up.',
  sag: 'Keep your back straight and body stiff.',
  pike: 'Keep your back straight and body stiff.',
  knees: 'Keep your knees straight.',
};

export const END_REASONS = {
  cadence_break: 'Broke the cadence — event ended',
  knees_down: 'Knees touched the ground — event ended',
  abdomen_down: 'Abdomen touched the ground — event ended',
  arms_down: 'Arms touched the ground — event ended',
  hands_lifted: 'Hand came off the ground — event ended',
  feet_lifted: 'Foot came off the ground — event ended',
};

// schedule: [{ type: 'up' | 'down', t: ms from audio start }], sorted.
export function createCadenceJudge(schedule, rules = CADENCE_RULES) {
  const ups = schedule.filter(c => c.type === 'up').map(c => c.t);
  const downs = schedule.filter(c => c.type === 'down').map(c => c.t);
  // Cycle 0 = the first UP (from the down start). Cycle k = DOWN before UP k, then UP k.
  const cycles = ups.map((u, k) => {
    const d = k === 0 ? null : downs.filter(x => x < u && x > ups[k - 1]).pop();
    const open = (d ?? u - 1500) - rules.windowEarlyMs;
    const nextD = downs.find(x => x > u);
    // Judge as soon as the lockout window has passed, so the rep count / comment can be
    // spoken in the quiet gap before the next "Down".
    const close = Math.min(nextD != null ? nextD - rules.windowEarlyMs : Infinity, u + rules.upLateMs);
    return { k, up: u, down: d, open, close };
  });

  let ci = 0;
  let frames = [];
  let reps = 0;
  let noReps = 0;
  let ended = null;
  const touch = { knees_down: null, abdomen_down: null, arms_down: null, hands_lifted: null, feet_lifted: null };

  function sure(p) { return p && p.score >= rules.minScore; }

  // Floor line through the hand and foot contact points (both should be on the floor).
  function floorY(j, x) {
    const foot = j.ankle || j.knee;
    if (!j.wrist || !foot) return null;
    const dx = foot.x - j.wrist.x;
    if (Math.abs(dx) < 1) return Math.max(j.wrist.y, foot.y);
    const f = (x - j.wrist.x) / dx;
    return j.wrist.y + f * (foot.y - j.wrist.y);
  }

  function contactChecks(t, m, calib) {
    const j = m.joints;
    const L = calib?.bodyLen || m.bodyLen;
    const found = {};
    if (sure(j.knee) && j.ankle && sure(j.wrist)) {
      const fy = floorY(j, j.knee.x);
      if (fy != null && fy - j.knee.y < rules.kneeFloor * L && (m.kneeAngle ?? 180) < 155) found.knees_down = true;
    }
    if (sure(j.hip) && sure(j.wrist)) {
      const fy = floorY(j, j.hip.x);
      if (fy != null && fy - j.hip.y < rules.hipFloor * L) found.abdomen_down = true;
    }
    if (sure(j.elbow) && sure(j.wrist)) {
      const fy = floorY(j, j.elbow.x);
      if (fy != null && fy - j.elbow.y < rules.elbowFloor * L) found.arms_down = true;
    }
    if (calib?.done) {
      if (sure(j.wrist) && calib.wristY - j.wrist.y > rules.liftFrac * L) found.hands_lifted = true;
      const foot = sure(j.ankle) ? j.ankle : null;
      if (foot && calib.ankleY - foot.y > rules.liftFrac * L) found.feet_lifted = true;
    }
    for (const key of Object.keys(touch)) {
      if (found[key]) {
        if (touch[key] == null) touch[key] = t;
        if (t - touch[key] >= rules.touchMs) return key;
      } else {
        touch[key] = null;
      }
    }
    return null;
  }

  function judgeCycle(c) {
    const tracked = frames.filter(f => f.m);
    const trackedFrac = frames.length ? tracked.length / frames.length : 0;
    if (tracked.length === 0) return { type: 'unsure', k: c.k };

    // The lockout has to come after the bottom of this rep (the cadet is still locked out
    // from the last rep when the cycle opens).
    let bottom = tracked[0];
    for (const f of tracked) if (f.m.elbow < bottom.m.elbow) bottom = f;
    const lockedAt = tracked.find(f => f.t >= c.up - rules.windowEarlyMs && f.m.lockedOut
      && f.m.inPosition !== false && (c.k === 0 || f.t > bottom.t));
    const beforeLock = tracked.filter(f => !lockedAt || f.t <= lockedAt.t);
    const reachedDepth = beforeLock.some(f => f.m.atDepth);
    let fault = null, streak = 0, kind = null;
    for (const f of beforeLock) {
      if (f.m.fault && f.m.fault === kind) streak++;
      else if (f.m.fault) { streak = 1; kind = f.m.fault; }
      else { streak = 0; kind = null; }
      if (streak >= rules.badFrames && !fault) fault = f.m.fault;
    }
    const elbows = tracked.map(f => f.m.elbow);
    const range = Math.max(...elbows) - Math.min(...elbows);

    // No attempt at all on this call, and we saw it clearly: cadence break.
    if (trackedFrac >= rules.minTracked && range < rules.noAttemptRange && !(c.k === 0 && lockedAt)) {
      return { type: 'end', reason: 'cadence_break', k: c.k };
    }
    if (c.k === 0) {
      if (lockedAt && !fault) return { type: 'rep', k: 0 };
      return { type: 'no_rep', reason: fault || 'lockout', k: 0 };
    }
    if (!reachedDepth) return { type: 'no_rep', reason: 'depth', k: c.k };
    if (!lockedAt) return { type: 'no_rep', reason: 'lockout', k: c.k };
    if (fault) return { type: 'no_rep', reason: fault, k: c.k };
    return { type: 'rep', k: c.k };
  }

  return {
    get reps() { return reps; },
    get noReps() { return noReps; },
    get ended() { return ended; },
    get cycle() { return cycles[ci] || null; },
    get done() { return ci >= cycles.length; },

    // Returns an array of events: { type: 'rep', count } | { type: 'no_rep', reason, comment, count }
    //   | { type: 'end', reason, text } — at most one 'end', after which nothing more happens.
    push(t, m, calib) {
      if (ended) return [];
      const events = [];
      if (m && reps + noReps > 0) {
        const touched = contactChecks(t, m, calib);
        if (touched) {
          ended = touched;
          return [{ type: 'end', reason: touched, text: END_REASONS[touched] }];
        }
      }
      while (ci < cycles.length && t >= cycles[ci].close) {
        const r = judgeCycle(cycles[ci]);
        ci++;
        frames = frames.filter(f => ci < cycles.length && f.t >= cycles[ci].open);
        if (r.type === 'rep') { reps++; events.push({ type: 'rep', count: reps }); }
        else if (r.type === 'no_rep') { noReps++; events.push({ type: 'no_rep', reason: r.reason, comment: COMMENTS[r.reason], count: reps }); }
        else if (r.type === 'end') {
          ended = r.reason;
          events.push({ type: 'end', reason: r.reason, text: END_REASONS[r.reason] });
          return events;
        }
      }
      if (ci < cycles.length && t >= cycles[ci].open) frames.push({ t, m });
      return events;
    },
  };
}
