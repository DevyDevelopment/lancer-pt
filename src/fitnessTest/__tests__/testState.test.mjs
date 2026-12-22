// Run: npx esbuild src/fitnessTest/__tests__/testState.test.mjs --bundle --platform=node --format=esm --outfile=/tmp/ft.mjs && node --test /tmp/ft.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENTS, REST_MS, MAX_REST_MS, ABANDON_MS, createTest, phaseOf, startEvent, recordResult, sessionInput,
  scoreTest, totalScore, problems, testsFromSessions, clock,
} from '../testState';

const T0 = 1_800_000_000_000;
const fresh = (gender = 'Male') => createTest({ id: 'test-0001', gender, now: T0,
  sessionIds: { pushup: 'sess-0001', plank: 'sess-0002', mile: 'sess-0003' } });
const run = (gender, reps, plank, mile, incomplete = false) => {
  let t = fresh(gender), now = T0;
  for (const [e, r] of [['pushup', { reps }], ['plank', { seconds: plank }], ['mile', { seconds: mile, incomplete }]]) {
    t = startEvent(t, e, now);
    t = recordResult(t, e, r, now + 60_000);
    now += 60_000 + REST_MS;
  }
  return t;
};

test('order is push-ups, rest, plank, rest, mile, done', () => {
  let t = fresh();
  assert.deepEqual(phaseOf(t, T0), { kind: 'ready', event: 'pushup', lateAt: null });
  t = recordResult(startEvent(t, 'pushup', T0), 'pushup', { reps: 40 }, T0 + 1000);
  assert.equal(phaseOf(t, T0 + 1000).kind, 'rest');
  assert.equal(phaseOf(t, T0 + 1000).event, 'plank');
  assert.equal(phaseOf(t, T0 + 1000 + REST_MS - 1).kind, 'rest');
  assert.equal(phaseOf(t, T0 + 1000 + REST_MS).kind, 'ready');
  const t2 = T0 + 1000 + REST_MS;
  t = recordResult(startEvent(t, 'plank', t2), 'plank', { seconds: 100 }, t2 + 100_000);
  assert.deepEqual([phaseOf(t, t2 + 100_000).kind, phaseOf(t, t2 + 100_000).event], ['rest', 'mile']);
  const t3 = t2 + 100_000 + REST_MS;
  t = recordResult(startEvent(t, 'mile', t3), 'mile', { seconds: 480 }, t3 + 480_000);
  assert.equal(phaseOf(t, t3 + 999_999_999).kind, 'done');
});

test('survives being saved and loaded, and the rest keeps counting while closed', () => {
  const t = recordResult(startEvent(fresh(), 'pushup', T0), 'pushup', { reps: 40 }, T0);
  const back = JSON.parse(JSON.stringify(t));
  assert.deepEqual(back, t);
  assert.equal(phaseOf(back, T0 + REST_MS).kind, 'ready');
});

test('a phone clock moved back never makes the rest longer than 5 minutes', () => {
  const t = recordResult(fresh(), 'pushup', { reps: 40 }, T0 + 3_600_000);
  assert.equal(phaseOf(t, T0).readyAt - T0, REST_MS);
});

test('a test left for hours expires, a finished one does not', () => {
  const t = recordResult(fresh(), 'pushup', { reps: 40 }, T0);
  assert.equal(phaseOf(t, T0 + ABANDON_MS + 1).kind, 'expired');
  assert.equal(phaseOf(run('Male', 40, 100, 480), T0 + 10 * ABANDON_MS).kind, 'done');
});

test('cut-off events and long rests make the test unofficial', () => {
  assert.deepEqual(problems(run('Male', 40, 100, 480)), []);
  let t = startEvent(startEvent(fresh(), 'pushup', T0), 'pushup', T0 + 5000);
  assert.deepEqual(problems(t), [{ code: 'restarted', event: 'pushup' }]);
  t = recordResult(startEvent(fresh(), 'pushup', T0), 'pushup', { reps: 4 }, T0);
  assert.deepEqual(problems(startEvent(t, 'plank', T0 + MAX_REST_MS)), []);
  assert.deepEqual(problems(startEvent(t, 'plank', T0 + MAX_REST_MS + 1)), [{ code: 'long_rest', event: 'plank' }]);
});

test('the first result stands', () => {
  const t = recordResult(recordResult(fresh(), 'pushup', { reps: 10 }, T0), 'pushup', { reps: 99 }, T0 + 1);
  assert.equal(t.results.pushup.reps, 10);
});

test('scores: male, female, unfinished mile', () => {
  assert.deepEqual(scoreTest(run('Male', 71, 200, 360)).counted, { pushup: 100, plank: 100, mile: 100 });
  assert.equal(scoreTest(run('Female', 42, 200, 421)).total, 300);
  assert.equal(scoreTest(run('Male', 40, 120, 480)).total, 57 + 75 + 60);
  assert.equal(scoreTest(run('Male', 40, 120, 900, true)).counted.mile, 0);
});

test('points over 100 count only when all three reach 100', () => {
  const a = scoreTest(run('Male', 80, 220, 361)); // mile 99
  assert.deepEqual([a.raw.pushup, a.counted.pushup, a.counted.plank, a.counted.mile, a.total, a.capped], [109, 100, 100, 99, 299, true]);
  const b = scoreTest(run('Male', 80, 220, 360));
  assert.deepEqual([b.total, b.extended, b.capped], [109 + 104 + 100, true, false]);
  assert.equal(totalScore({}).total, 0);
});

test('session inputs carry the test id, or not when the test was dropped', () => {
  const t = run('Male', 40, 100, 480);
  assert.deepEqual(sessionInput(t, 'pushup'), { sessionId: 'sess-0001', type: 'pushup', fitnessTestId: 'test-0001', fitnessTestOfficial: true, pushupReps: 40 });
  assert.equal('fitnessTestId' in sessionInput(t, 'plank', { asTest: false }), false);
  assert.equal(sessionInput(t, 'mile').mileSeconds, 480);
});

test('history groups sessions by test, and a missing event is 0', () => {
  const s = (type, score, id, at, extra) => ({ type, score, fitnessTestId: id, createdAt: { toDate: () => new Date(at) }, ...extra });
  const h = testsFromSessions([
    s('pushup', 110, 'a', 1), s('plank', 90, 'a', 2), s('mile', 80, 'a', 3),
    s('plank', 50, 'b', 9, { fitnessTestOfficial: false }), { type: 'mile', score: 99 },
  ]);
  assert.deepEqual(h.map(t => [t.id, t.total, t.official]), [['b', 50, false], ['a', 270, true]]);
});

test('clock', () => { assert.equal(clock(REST_MS), '5:00'); assert.equal(clock(1), '0:01'); assert.equal(clock(-5), '0:00'); });
test('events', () => assert.equal(EVENTS.length, 3));
