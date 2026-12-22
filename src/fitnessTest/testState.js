// The fitness test: push-ups, 5 min rest, plank, 5 min rest, mile, one score.
// Pure rules, no React Native or Firebase, so they can be tested with node.
// Source: Chapter 6, Physical Strength Team Regulations (NWDRC).
//
// Everything is worked out from saved timestamps instead of a running timer, so
// a locked phone or a closed app never loses the test or the rest clock.

import { getPushupScore } from '../data/pushupScores';
import { getPlankScore } from '../data/plankScores';
import { getMileScore } from '../data/mileScores';

export const EVENTS = ['pushup', 'plank', 'mile'];

const MIN = 60 * 1000;
/** 1b: at least 5 but not more than 15 minutes between events. */
export const REST_MS = 5 * MIN;
export const MAX_REST_MS = 15 * MIN;
/** A test left alone this long can't be continued. */
export const ABANDON_MS = 3 * 60 * MIN;

export function createTest({ id, sessionIds, gender, now }) {
  return {
    v: 1, id, sessionIds,
    gender: gender === 'Female' ? 'Female' : 'Male',
    createdAt: now,
    startedAt: {},  // event -> when the cadet pressed start (latest try)
    restarts: {},   // event -> how many times it was cut off and started again
    results: {},    // event -> { ...session result, endedAt }
    saved: {},      // event -> 'saved' | 'queued' | 'skipped' | 'refused'
  };
}

function lastActivity(test) {
  return Math.max(test.createdAt,
    ...Object.values(test.startedAt), ...Object.values(test.results).map(r => r.endedAt));
}

/**
 * Where the test is right now:
 *   { kind: 'ready', event, lateAt }          press start (lateAt: when the 15 min limit passes, null for the first event)
 *   { kind: 'rest', event, readyAt, lateAt }  resting before `event`
 *   { kind: 'done' }                          all three events have a result
 *   { kind: 'expired' }                       left unfinished for hours
 */
export function phaseOf(test, now) {
  const event = EVENTS.find(e => !test.results[e]);
  if (!event) return { kind: 'done' };
  if (now - lastActivity(test) > ABANDON_MS) return { kind: 'expired' };
  const prev = EVENTS[EVENTS.indexOf(event) - 1];
  if (!prev) return { kind: 'ready', event, lateAt: null };
  const endedAt = test.results[prev].endedAt;
  const readyAt = endedAt + REST_MS;
  const lateAt = endedAt + MAX_REST_MS;
  // Never show more than a full rest, even if the phone's clock was moved back.
  if (now < readyAt) return { kind: 'rest', event, readyAt: Math.min(readyAt, now + REST_MS), lateAt };
  return { kind: 'ready', event, lateAt };
}

/** The cadet pressed start inside the event. Starting again after being cut off is remembered. */
export function startEvent(test, event, now) {
  if (test.results[event]) return test;
  const again = !!test.startedAt[event];
  return {
    ...test,
    startedAt: { ...test.startedAt, [event]: now },
    restarts: again ? { ...test.restarts, [event]: (test.restarts[event] || 0) + 1 } : test.restarts,
  };
}

/** Saves an event's result. The first result stands. */
export function recordResult(test, event, result, now) {
  if (test.results[event]) return test;
  return { ...test, notice: null, results: { ...test.results, [event]: { ...result, endedAt: now } } };
}

/** What submitSession needs for one event. */
export function sessionInput(test, event, { asTest = true } = {}) {
  const r = test.results[event];
  const base = { sessionId: test.sessionIds[event], type: event };
  if (asTest) Object.assign(base, { fitnessTestId: test.id, fitnessTestOfficial: problems(test).length === 0 });
  if (event === 'pushup') return { ...base, pushupReps: r.reps || 0 };
  if (event === 'plank') return { ...base, plankSeconds: r.seconds || 0, plankWarnings: r.warnings || 0 };
  return { ...base, mileSeconds: r.seconds || 0, mileIncomplete: !!r.incomplete, lapSplits: r.lapSplits || [] };
}

/** An event's points before the all-three-at-100 rule. */
export function rawScore(event, r, gender) {
  if (!r) return 0;
  if (event === 'pushup') return getPushupScore(r.reps || 0, gender);
  if (event === 'plank') return getPlankScore(r.seconds || 0, gender);
  return r.incomplete ? 0 : getMileScore(r.seconds, gender);
}

/** 3d: points over 100 only count when all three events reach 100. */
export function totalScore(raw) {
  const extended = EVENTS.every(e => (raw[e] || 0) >= 100);
  const counted = {};
  for (const e of EVENTS) counted[e] = extended ? raw[e] : Math.min(100, raw[e] || 0);
  return {
    counted, extended,
    total: EVENTS.reduce((sum, e) => sum + counted[e], 0),
    capped: !extended && EVENTS.some(e => (raw[e] || 0) > 100),
  };
}

export function scoreTest(test) {
  const raw = {};
  for (const e of EVENTS) raw[e] = rawScore(e, test.results[e], test.gender);
  return { raw, ...totalScore(raw) };
}

/** Reasons this test doesn't follow the official rules: [{ code, event }]. */
export function problems(test) {
  const out = [];
  EVENTS.forEach((event, i) => {
    if (test.restarts[event]) out.push({ code: 'restarted', event });
    const prev = test.results[EVENTS[i - 1]];
    if (prev && test.startedAt[event] - prev.endedAt > MAX_REST_MS) out.push({ code: 'long_rest', event });
  });
  return out;
}

const timeOf = v => (v?.toDate ? v.toDate() : v instanceof Date ? v : new Date(v || 0)).getTime();

/**
 * Past tests from saved sessions, newest first: [{ id, at, total, counted, official }].
 * An event that was too short to be saved is missing here and is worth 0.
 */
export function testsFromSessions(sessions) {
  const byId = new Map();
  for (const s of sessions || []) {
    if (!s.fitnessTestId || !EVENTS.includes(s.type)) continue;
    const t = byId.get(s.fitnessTestId) || { id: s.fitnessTestId, at: 0, raw: {}, official: true };
    t.raw[s.type] = s.score || 0;
    t.at = Math.max(t.at, timeOf(s.createdAt));
    if (s.fitnessTestOfficial === false) t.official = false;
    byId.set(t.id, t);
  }
  return [...byId.values()]
    .map(({ raw, ...t }) => ({ ...t, ...totalScore(raw) }))
    .sort((a, b) => b.at - a.at);
}

/** m:ss, rounded up so a countdown shows 0:00 only when it's over. */
export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
