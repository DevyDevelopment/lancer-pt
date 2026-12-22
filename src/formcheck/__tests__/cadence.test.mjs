import test from 'node:test';
import assert from 'node:assert/strict';
import { createCadenceJudge } from '../cadenceJudge.js';
import { createPushupAnalyzer } from '../pushupAnalyzer.js';
import { createSmoother } from '../poseMath.js';

// Same synthetic side-view body as analyzers.test.mjs.
function pose({ elbowDeg = 175, hipDrop = 0, kneeDrop = 0, wristLift = 0, score = 0.9 }) {
  const floor = 600, ua = 60, fa = 60;
  const h = Math.sqrt(ua ** 2 + fa ** 2 - 2 * ua * fa * Math.cos((elbowDeg * Math.PI) / 180));
  const wrist = { x: 300, y: floor - wristLift };
  const shoulder = { x: 300, y: floor - h - wristLift };
  const off = Math.sqrt(Math.max(0, ua ** 2 - (h / 2) ** 2));
  const elbow = { x: 300 + off, y: floor - h / 2 - wristLift };
  const ankle = { x: 800, y: floor - 10 };
  const hip = { x: (shoulder.x + ankle.x) / 2, y: (shoulder.y + ankle.y) / 2 + hipDrop };
  const knee = { x: (hip.x + ankle.x) / 2, y: (hip.y + ankle.y) / 2 + kneeDrop };
  const k = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0.05 }));
  [[5, shoulder], [7, elbow], [9, wrist], [11, hip], [13, knee], [15, ankle]].forEach(([i, p]) => { k[i] = { ...p, score }; });
  return { keypoints: k, width: 1280, height: 720 };
}

const schedule = [];
for (let k = 0; k < 8; k++) {
  const up = 5000 + 3000 * k;
  if (k > 0) schedule.push({ type: 'down', t: up - 1500 });
  schedule.push({ type: 'up', t: up });
}

// Elbow angle the cadet shows at time t when following the cadence with a given depth.
function follow(t, { depth = 80, from = 0, stopAfter = Infinity, top = 172 } = {}) {
  if (t < 5000 - 700) return 70;                           // starting in the down position
  if (t < 5000) return 70 + (top - 70) * ((t - 4300) / 700); // first UP
  const k = Math.floor((t - 5000) / 3000);
  if (k >= stopAfter) return top;                          // stops moving (rests at top)
  const phase = (t - 5000) - k * 3000;                     // 0..3000; DOWN at 1500, UP at 3000
  if (phase < 1500) return top;
  if (phase < 2200) return top - (top - depth) * ((phase - 1500) / 700);
  if (phase < 2600) return depth;
  return depth + (top - depth) * ((phase - 2600) / 400);
}

function run(elbowAt, extra = () => ({}), until = 29000) {
  const an = createPushupAnalyzer();
  const sm = createSmoother();
  const judge = createCadenceJudge(schedule);
  const events = [];
  for (let t = 0; t <= until; t += 66) {
    const p = pose({ elbowDeg: elbowAt(t), ...extra(t) });
    const r = an.push({ ...p, keypoints: sm.push(p.keypoints), t });
    events.push(...judge.push(t, r.metrics, an.calibration).map(e => ({ ...e, t })));
    if (judge.ended) break;
  }
  return { events, judge };
}

test('cadence: a cadet following every call gets every rep', () => {
  const { judge, events } = run(t => follow(t));
  assert.equal(judge.ended, null, JSON.stringify(events.filter(e => e.type !== 'rep')));
  assert.equal(judge.reps, 8);
});

test('cadence: shallow reps are not counted and get "must go lower"', () => {
  const { judge, events } = run(t => follow(t, { depth: 125 }));
  assert.equal(judge.reps, 1);
  const nr = events.filter(e => e.type === 'no_rep');
  assert.ok(nr.length >= 6);
  assert.equal(nr[0].comment, 'Must go lower.');
  assert.equal(judge.ended, null);
});

test('cadence: stopping (resting at the top through a whole call) ends the event', () => {
  const { judge, events } = run(t => follow(t, { stopAfter: 3 }));
  assert.equal(judge.ended, 'cadence_break');
  assert.equal(judge.reps, 4);
  assert.equal(events.at(-1).type, 'end');
});

test('cadence: lost tracking never ends the event', () => {
  const { judge } = run(t => follow(t, { stopAfter: 3 }), t => (t > 12000 ? { score: 0.1 } : {}));
  assert.equal(judge.ended, null);
});

test('cadence: knees dropping to the floor ends the event', () => {
  const { judge } = run(t => follow(t), t => (t > 15000 ? { kneeDrop: 60, hipDrop: 30 } : {}));
  assert.equal(judge.ended, 'knees_down');
});

test('cadence: a hand coming off the floor ends the event', () => {
  const { judge } = run(t => follow(t), t => (t > 15000 && t < 16500 ? { wristLift: 80 } : {}));
  assert.equal(judge.ended, 'hands_lifted');
});

test('cadence: a brief wobble near the floor does not end the event', () => {
  const { judge } = run(t => follow(t), t => (t > 15000 && t < 15300 ? { kneeDrop: 60 } : {}));
  assert.equal(judge.ended, null);
  // The bent knees still cost that one rep, but the test goes on.
  assert.equal(judge.reps, 7);
  assert.equal(judge.noReps, 1);
});

import { CADENCE_SCHEDULE, FIRST_UP_MS, DOWN_UP_MS, MAX_CADENCE_REPS } from '../cadenceSchedule.js';

test('real recording schedule: 114 reps max, one every ~3.16 s', () => {
  assert.equal(MAX_CADENCE_REPS, 114);
  const gaps = DOWN_UP_MS.slice(1).map(([, u], i) => u - DOWN_UP_MS[i][1]);
  assert.ok(gaps.every(g => g > 3100 && g < 3250));
  assert.ok(DOWN_UP_MS.every(([d, u]) => u - d > 600 && u - d < 800));
});

test('real recording schedule: a cadet following the calls gets every rep', () => {
  // Elbow angle when following "Down" (reach bottom ~0.5 s later) and "Up" (lock out ~0.5 s later).
  const elbowAt = t => {
    if (t < FIRST_UP_MS) return 70;
    if (t < FIRST_UP_MS + 500) return 70 + 102 * ((t - FIRST_UP_MS) / 500);
    let e = 172;
    for (const [d, u] of DOWN_UP_MS) {
      if (t >= d && t < u) e = 172 - 92 * Math.min(1, (t - d) / 450);
      if (t >= u && t < u + 500) e = 80 + 92 * ((t - u) / 500);
    }
    return e;
  };
  const an = createPushupAnalyzer();
  const sm = createSmoother();
  const judge = createCadenceJudge(CADENCE_SCHEDULE);
  for (let t = 0; t <= 60000; t += 66) {
    const p = pose({ elbowDeg: elbowAt(t) });
    const r = an.push({ ...p, keypoints: sm.push(p.keypoints), t });
    for (const e of judge.push(t, r.metrics, an.calibration)) if (process.env.DBG) console.log(t, an.state, JSON.stringify(e));
  }
  assert.equal(judge.ended, null);
  const expected = 1 + DOWN_UP_MS.filter(([, u]) => u + 1300 <= 60000).length;
  assert.equal(judge.reps, expected);
});

test('cadence: a standing person reaching "lockout" on the first UP is not rep 1', () => {
  const an = createPushupAnalyzer();
  const judge = createCadenceJudge(schedule);
  const events = [];
  // Standing in a long lunge, body in a straight line about 57 degrees off flat (no sag or pike).
  const k = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0.05 }));
  const put = (i, x, y) => { k[i] = { x, y, score: 0.9 }; };
  put(5, 600, 170); put(7, 680, 175); put(11, 735, 381); put(13, 825, 522); put(15, 900, 640);
  for (let t = 0; t <= 6500; t += 66) {
    // Arms bent until just before the first UP, then pushed out straight on the call.
    const a = (t < 4300 ? 80 : Math.min(178, 80 + (t - 4300) / 7)) * Math.PI / 180;
    put(9, 680 - 80 * Math.cos(a), 175 + 80 * Math.sin(a));
    const r = an.push({ keypoints: k.map(p => ({ ...p })), width: 1280, height: 720, t });
    events.push(...judge.push(t, r.metrics, an.calibration));
  }
  assert.equal(judge.reps, 0, JSON.stringify(events));
});
