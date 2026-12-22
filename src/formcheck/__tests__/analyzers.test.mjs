// Run: node --test src/formcheck/__tests__/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPushupAnalyzer } from '../pushupAnalyzer.js';
import { createPlankAnalyzer } from '../plankAnalyzer.js';
import { angle, offsetFromLine } from '../poseMath.js';

// Synthetic side-view body (left side facing camera), feet on the right, head on the left.
// elbowDeg: elbow angle. hipDrop: px the hip sits below (+) / above (-) the straight line.
function pushupPose({ elbowDeg = 175, hipDrop = 0, kneeDrop = 0, t, score = 0.9, side = 'left' }) {
  const floor = 600, upperArm = 60, forearm = 60;
  // Wrist on the floor under the shoulder; solve for the shoulder height from the elbow angle.
  const half = (elbowDeg * Math.PI) / 180 / 2;
  const h = Math.cos(half) * 0 + Math.sqrt(upperArm ** 2 + forearm ** 2 - 2 * upperArm * forearm * Math.cos((elbowDeg * Math.PI) / 180));
  const wrist = { x: 300, y: floor };
  const shoulder = { x: 300, y: floor - h };
  // Elbow sticks out backward (toward the feet).
  const mid = { x: 300, y: floor - h / 2 };
  const off = Math.sqrt(Math.max(0, upperArm ** 2 - (h / 2) ** 2));
  void half;
  const elbow = { x: mid.x + off, y: mid.y };
  const ankle = { x: 800, y: floor - 10 };
  const hip = { x: (shoulder.x + ankle.x) / 2, y: (shoulder.y + ankle.y) / 2 + hipDrop };
  const knee = { x: (hip.x + ankle.x) / 2, y: (hip.y + ankle.y) / 2 + kneeDrop };
  const k = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0.05 }));
  const put = (i, p) => { k[i] = { ...p, score }; };
  const L = side === 'left' ? [5, 7, 9, 11, 13, 15] : [6, 8, 10, 12, 14, 16];
  put(L[0], shoulder); put(L[1], elbow); put(L[2], wrist); put(L[3], hip); put(L[4], knee); put(L[5], ankle);
  return { keypoints: k, width: 1280, height: 720, t };
}

const clocks = new WeakMap();
function runSequence(an, angles, opts = {}) {
  let t = clocks.get(an) || 0;
  const events = [];
  for (const a of angles) {
    t += 50;
    const r = an.push(pushupPose({ elbowDeg: a, t, ...(typeof opts === 'function' ? opts(a, t) : opts) }));
    if (r.event) events.push(r.event);
  }
  clocks.set(an, t);
  return events;
}

const UP = Array(16).fill(175);
const goodRep = [175, 160, 140, 120, 100, 88, 85, 88, 100, 120, 140, 160, 175, 175];

test('synthetic pose produces the elbow angle we asked for', () => {
  const p = pushupPose({ elbowDeg: 90, t: 0 });
  const a = angle(p.keypoints[5], p.keypoints[7], p.keypoints[9]);
  assert.ok(Math.abs(a - 90) < 1, `got ${a}`);
});

test('offsetFromLine sign: below the line is positive either direction', () => {
  assert.ok(offsetFromLine({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 2 }) > 0);
  assert.ok(offsetFromLine({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 2 }) > 0);
  assert.ok(offsetFromLine({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: -2 }) < 0);
});

test('counts clean push-ups', () => {
  const an = createPushupAnalyzer();
  const ev = runSequence(an, [...UP, ...goodRep, ...goodRep, ...goodRep]);
  assert.deepEqual(ev.map(e => e.type), ['rep', 'rep', 'rep']);
  assert.equal(an.reps, 3);
});

test('half rep (not deep enough) is a no-rep', () => {
  const an = createPushupAnalyzer();
  const shallow = [175, 160, 140, 125, 115, 125, 140, 160, 175];
  const ev = runSequence(an, [...UP, ...shallow, ...goodRep]);
  assert.deepEqual(ev.map(e => e.type + ':' + (e.reason || '')), ['no_rep:depth', 'rep:']);
});

test('sagging hips during the rep is a no-rep', () => {
  const an = createPushupAnalyzer();
  let i = 0;
  const seq = [...UP, ...goodRep];
  const ev = runSequence(an, seq, () => ({ hipDrop: i++ >= 20 && i < 26 ? 60 : 0 }));
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, 'no_rep');
  assert.equal(ev[0].reason, 'sag');
});

test('piking hips during the rep is a no-rep', () => {
  const an = createPushupAnalyzer();
  let i = 0;
  const ev = runSequence(an, [...UP, ...goodRep], () => ({ hipDrop: i++ >= 20 && i < 26 ? -80 : 0 }));
  assert.equal(ev[0]?.reason, 'pike');
});

test('not locking out between reps is a no-rep', () => {
  const an = createPushupAnalyzer();
  const noLock = [175, 150, 130, 110, 90, 85, 100, 120, 135, 140, 125, 110, 90, 85, 100, 130, 160, 175];
  const ev = runSequence(an, [...UP, ...noLock]);
  assert.deepEqual(ev.map(e => e.type + ':' + (e.reason || '')), ['no_rep:lockout', 'rep:']);
});

test('needs a solid up position before counting', () => {
  const an = createPushupAnalyzer();
  // Starts already bent: nothing should count until a lockout is held.
  const ev = runSequence(an, [90, 90, 100, 120, 140, 160, 175, ...goodRep]);
  assert.deepEqual(ev.map(e => e.type), []);
  const ev2 = runSequence(an, [...UP, ...goodRep]);
  assert.deepEqual(ev2.map(e => e.type), ['rep']);
});

test('works when the camera sees the right side', () => {
  const an = createPushupAnalyzer();
  const ev = runSequence(an, [...UP, ...goodRep], { side: 'right' });
  assert.equal(an.reps, 1);
  assert.equal(ev.length, 1);
});

test('lost tracking reports lost', () => {
  const an = createPushupAnalyzer();
  const r = an.push(pushupPose({ t: 0, score: 0.1 }));
  assert.equal(r.status, 'lost');
});

// ── Plank ───────────────────────────────────────────────────────────────────
function plankPose({ t, hipDrop = 0, kneeDrop = 0, score = 0.9 }) {
  // Forearm plank: elbow on the floor under the shoulder.
  const floor = 600;
  const shoulder = { x: 300, y: floor - 130 };
  const elbow = { x: 300, y: floor };
  const wrist = { x: 220, y: floor };
  const ankle = { x: 800, y: floor - 10 };
  const hip = { x: 550, y: (shoulder.y + ankle.y) / 2 + hipDrop };
  const knee = { x: 675, y: (hip.y + ankle.y) / 2 + kneeDrop };
  const k = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0.05 }));
  [[5, shoulder], [7, elbow], [9, wrist], [11, hip], [13, knee], [15, ankle]].forEach(([i, p]) => { k[i] = { ...p, score }; });
  return { keypoints: k, width: 1280, height: 720, t };
}

function runPlank(an, frames) {
  const out = [];
  frames.forEach(([ms, opts]) => out.push(an.push(plankPose({ t: ms, ...opts }))));
  return out;
}

test('plank: good form keeps the timer running', () => {
  const an = createPlankAnalyzer();
  const r = runPlank(an, Array.from({ length: 40 }, (_, i) => [i * 100, {}]));
  assert.ok(r.every(x => x.timing && x.status === 'good'));
});

test('plank: a short wobble is not a warning', () => {
  const an = createPlankAnalyzer();
  const frames = Array.from({ length: 30 }, (_, i) => [i * 100, i >= 10 && i < 15 ? { hipDrop: 60 } : {}]);
  const r = runPlank(an, frames);
  assert.equal(r.filter(x => x.event).length, 0);
  assert.equal(an.warnings, 0);
});

test('plank: sustained sag warns once, second break ends', () => {
  const an = createPlankAnalyzer();
  const frames = [];
  let t = 0;
  const add = (n, o) => { for (let i = 0; i < n; i++) { frames.push([t, o]); t += 100; } };
  add(10, {});              // good
  add(15, { hipDrop: 60 }); // 1.5s sag -> warning
  add(25, {});              // recover 2.5s
  add(15, { hipDrop: -90 }); // pike -> end
  const ev = runPlank(an, frames).filter(x => x.event).map(x => x.event);
  assert.deepEqual(ev.map(e => e.type), ['warning', 'end']);
  assert.equal(ev[0].reason, 'sag');
  assert.equal(ev[1].reason, 'form_break');
});

test('plank: timer pauses during a held break', () => {
  const an = createPlankAnalyzer();
  const r = runPlank(an, [[0, {}], [100, { hipDrop: 60 }], [200, { hipDrop: 60 }], [400, { hipDrop: 60 }]]);
  assert.equal(r[3].timing, false);
});

test('plank: hips on the ground ends the event', () => {
  const an = createPlankAnalyzer();
  const frames = [[0, {}], ...Array.from({ length: 20 }, (_, i) => [100 + i * 100, { hipDrop: 120 }])];
  const ev = runPlank(an, frames).filter(x => x.event?.type === 'end');
  assert.equal(ev[0].event.reason, 'body_down');
});

test('plank: no timing until the cadet is in position', () => {
  const an = createPlankAnalyzer();
  const r = runPlank(an, [[0, { hipDrop: 120 }], [100, { hipDrop: 120 }]]);
  assert.ok(r.every(x => !x.timing && x.status === 'setup'));
});

// ── Calibration ─────────────────────────────────────────────────────────────
import { createSetupGate, checkSetup, phoneOrientation } from '../setupCheck.js';

test('calibration: a cadet whose hip keypoint sits a bit low still gets clean reps', () => {
  const an = createPushupAnalyzer();
  // 36 px ~ 0.07 of body length: under the sag limit at the top, but would tip over it
  // with normal mid-rep noise if not calibrated.
  const ev = runSequence(an, [...UP, ...goodRep, ...goodRep], { hipDrop: 40 });
  assert.equal(an.calibration.done, true);
  assert.ok(an.calibration.hipBase > 0.03 && an.calibration.hipBase <= 0.04);
  assert.deepEqual(ev.map(e => e.type), ['rep', 'rep']);
});

test('calibration cannot excuse a real sag', () => {
  const an = createPushupAnalyzer();
  let i = 0;
  const ev = runSequence(an, [...UP, ...goodRep], () => ({ hipDrop: i++ >= 20 && i < 26 ? 40 + 50 : 40 }));
  assert.equal(ev[0]?.reason, 'sag');
});

test('calibration resets between sessions', () => {
  const an = createPushupAnalyzer();
  runSequence(an, [...UP], { hipDrop: 40 });
  assert.equal(an.calibration.done, true);
  an.reset();
  assert.equal(an.calibration.done, false);
});

// ── Start check ─────────────────────────────────────────────────────────────
test('phone orientation from the accelerometer', () => {
  assert.equal(phoneOrientation({ x: 0.98, y: 0.05, z: 0.1 }), 'landscape');
  assert.equal(phoneOrientation({ x: -0.99, y: 0.0, z: 0.1 }), 'landscape');
  assert.equal(phoneOrientation({ x: 0.05, y: -0.99, z: 0.1 }), 'portrait');
  assert.equal(phoneOrientation({ x: 0.05, y: 0.1, z: -0.99 }), 'flat');
  assert.equal(phoneOrientation(null), 'unknown');
});

test('start check: wrong phone orientation is the first thing reported', () => {
  const p = pushupPose({ t: 0 });
  assert.equal(checkSetup(p, 'portrait').hint, 'TURN YOUR PHONE SIDEWAYS');
  assert.equal(checkSetup(p, 'flat').issue, 'orientation');
});

test('start check: missing feet, head, or person', () => {
  const p = pushupPose({ t: 0 });
  p.keypoints[3] = { x: 290, y: 470, score: 0.8 }; // ear
  assert.equal(checkSetup(p, 'landscape').ok, true);
  const noFeet = JSON.parse(JSON.stringify(p));
  noFeet.keypoints[15].score = 0.1; noFeet.keypoints[13].score = 0.1;
  assert.equal(checkSetup(noFeet, 'landscape').issue, 'feet');
  const offEdge = JSON.parse(JSON.stringify(p));
  offEdge.keypoints[15].x = 1275;
  assert.equal(checkSetup(offEdge, 'landscape').issue, 'feet');
  assert.equal(checkSetup(null, 'landscape').issue, 'no_person');
  assert.equal(checkSetup(p, 'unknown').ok, true); // web / no sensor never blocks
});

test('start check: facing the camera instead of side-on', () => {
  const p = pushupPose({ t: 0 });
  p.keypoints[3] = { x: 290, y: 470, score: 0.8 };
  p.keypoints[6] = { x: p.keypoints[5].x + 200, y: p.keypoints[5].y, score: 0.9 };
  assert.equal(checkSetup(p, 'landscape').issue, 'facing');
});

test('start check: too far away', () => {
  const p = pushupPose({ t: 0 });
  p.keypoints[3] = { x: 290, y: 470, score: 0.8 };
  const small = { ...p, width: 4000, height: 2250 };
  assert.equal(checkSetup(small, 'landscape').issue, 'far');
});

test('start gate needs a steady second of OK', () => {
  const g = createSetupGate();
  const p = pushupPose({ t: 0 });
  p.keypoints[3] = { x: 290, y: 470, score: 0.8 };
  assert.equal(g.push(p, 'landscape', 0).ready, false);
  assert.equal(g.push(p, 'landscape', 600).ready, false);
  assert.equal(g.push(p, 'portrait', 800).ready, false);
  assert.equal(g.push(p, 'landscape', 900).ready, false);
  assert.equal(g.push(p, 'landscape', 1950).ready, true);
});

test('plank: not fixing the problem after the warning ends the event', () => {
  const an = createPlankAnalyzer();
  const frames = [];
  let t = 0;
  for (let i = 0; i < 10; i++) { frames.push([t, {}]); t += 100; }
  for (let i = 0; i < 50; i++) { frames.push([t, { hipDrop: 55 }]); t += 100; }
  const ev = runPlank(an, frames).filter(x => x.event).map(x => x.event);
  assert.deepEqual(ev.map(e => e.type), ['warning', 'end']);
  assert.equal(ev[1].reason, 'form_break');
});

// A person standing in a lunge, arms out straight, side-on to the camera.
function lungePose() {
  const k = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0.05 }));
  const put = (i, x, y) => { k[i] = { x, y, score: 0.9 }; };
  put(3, 600, 120); put(5, 600, 170); put(7, 680, 175); put(9, 760, 180); // ear, shoulder, arm straight out
  put(11, 610, 380); put(13, 760, 400); put(15, 900, 640);                 // hip, back knee, back ankle
  return { keypoints: k, width: 1280, height: 720 };
}

test('start check: standing in a lunge does not pass, push-up and plank positions do', () => {
  const lunge = lungePose();
  assert.equal(checkSetup(lunge, 'landscape').issue, 'not_down');
  assert.equal(checkSetup(lunge, 'unknown').ok, false); // web too
  const gate = createSetupGate();
  let r;
  for (let t = 0; t <= 3000; t += 100) r = gate.push(lunge, 'landscape', t);
  assert.equal(r.ready, false);

  for (const elbowDeg of [175, 130, 80]) {             // top, half way, bottom
    const p = pushupPose({ elbowDeg, t: 0 });
    p.keypoints[3] = { x: 290, y: p.keypoints[5].y - 30, score: 0.8 };
    assert.equal(checkSetup(p, 'landscape').ok, true, `push-up at ${elbowDeg}`);
  }
  const plank = plankPose({ t: 0 });
  plank.keypoints[3] = { x: 290, y: 440, score: 0.8 };
  assert.equal(checkSetup(plank, 'landscape').ok, true);
  // Long arms, short legs, phone low: body line about 31 degrees off flat still passes.
  const tall = pushupPose({ t: 0 });
  tall.keypoints[3] = { x: 290, y: tall.keypoints[5].y - 30, score: 0.8 };
  tall.keypoints[15] = { x: tall.keypoints[5].x + 350, y: tall.keypoints[5].y + 210, score: 0.9 };
  assert.equal(checkSetup(tall, 'landscape').ok, true);
});
