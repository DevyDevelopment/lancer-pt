// Pure Lancer PT game rules: scoring, points, streaks, tier and badges.
// No Firebase or React Native here, so these run (and are tested) anywhere.
// submitSession (src/firebase/scoring.js) calls these inside the same
// Firestore write that saves a session.

import { getPushupScore } from '../data/pushupScores';
import { getPlankScore } from '../data/plankScores';
import { getMileScore } from '../data/mileScores';
import { getTierFromScore, fitnessRating, IRON_MIN_RATING } from '../constants/tiers';
import { checkSessionBadges, checkTierBadges } from './badgeEngine';

export const DAILY_CAP_PER_EVENT = 8;
export const DECAY_RATE = 0.05;
export const DECAY_AFTER_DAYS = 7;
export const MAX_DECAYS_IN_A_ROW = 3;
/** Fitness Rating (overall board score) needed to hold IronMan / IronWoman. */
export const IRON_THRESHOLD = IRON_MIN_RATING;
export const BOARDS = ['pushups', 'plank', 'mile', 'overall'];
/** Fastest believable high-school mile (the world record is 3:43). */
export const MIN_MILE_SECONDS = 225;
/** Fastest believable 400 m lap (the world record is 43 s). */
export const MIN_LAP_SECONDS = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

export class RuleError extends Error {
  constructor(message, code = 'invalid-argument') { super(message); this.code = code; }
}

/**
 * Shortest sessions that count. Anything shorter is not saved at all, so it
 * can't add points, sessions, streak days or badges. A real attempt that ends
 * early (a missed cadence rep after a few push-ups, a form break at 0:30) still counts.
 */
export const MIN_SESSION = { pushupReps: 1, plankSeconds: 10 };

/** Why a session is too short to count, or null when it counts. */
export function tooShortReason(input) {
  switch (input?.type) {
    case 'pushup':
      return (Number(input.pushupReps) || 0) < MIN_SESSION.pushupReps
        ? 'No push-ups were counted, so this session was not saved.' : null;
    case 'plank':
      return (Number(input.plankSeconds) || 0) < MIN_SESSION.plankSeconds
        ? `Planks under ${MIN_SESSION.plankSeconds} seconds don't count, so this session was not saved.` : null;
    case 'mile':
      return input.mileIncomplete === true
        ? "The mile wasn't finished, so this session was not saved." : null;
    default:
      return null;
  }
}

function intIn(v, min, max, name) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new RuleError(`${name} must be a number.`);
  const n = Math.round(v);
  if (n < min || n > max) throw new RuleError(`${name} must be between ${min} and ${max}.`);
  return n;
}

export function fmtSecs(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Local calendar day, YYYY-MM-DD (the phone's time zone). */
export function dayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY_MS);
}

export function toDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v.toDate === 'function') return v.toDate();
  if (typeof v === 'number') return new Date(v);
  return null;
}

/**
 * Checks what the session screen measured and scores it from the official
 * tables. Throws RuleError for impossible values.
 * Returns { type, score, durationSeconds, goalAmount, fields }.
 */
export function scoreSession(input, gender) {
  const g = gender === 'Female' ? 'Female' : 'Male';
  switch (input?.type) {
    case 'pushup': {
      const reps = intIn(input.pushupReps, 0, 200, 'Push-up reps');
      const score = getPushupScore(reps, g);
      return { type: 'pushup', score, durationSeconds: 360, goalAmount: reps,
        fields: { pushupReps: reps, pushupScore: score } };
    }
    case 'plank': {
      const secs = intIn(input.plankSeconds, 0, 1800, 'Plank seconds');
      const warnings = input.plankWarnings == null ? 0 : intIn(input.plankWarnings, 0, 1000, 'Plank warnings');
      const score = getPlankScore(secs, g);
      return { type: 'plank', score, durationSeconds: Math.max(60, secs), goalAmount: secs,
        fields: { plankSeconds: secs, plankWarnings: warnings, plankScore: score } };
    }
    case 'mile': {
      const incomplete = input.mileIncomplete === true;
      const secs = intIn(input.mileSeconds, 0, 7200, 'Mile time');
      if (!incomplete && secs < MIN_MILE_SECONDS) {
        throw new RuleError('That mile time is faster than anyone can run. Check GPS and try again.');
      }
      const laps = Array.isArray(input.lapSplits)
        ? input.lapSplits.slice(0, 20).map((v, i) => intIn(v, 0, 7200, `Lap ${i + 1}`))
        : [];
      if (!incomplete && laps.some(l => l > 0 && l < MIN_LAP_SECONDS)) {
        throw new RuleError('One lap was faster than a person can run. Check GPS and try again.');
      }
      const score = incomplete ? 0 : getMileScore(secs, g);
      return { type: 'mile', score, durationSeconds: Math.max(60, secs), goalAmount: incomplete ? 0 : 1,
        fields: { mileSeconds: secs, mileScore: score, mileIncomplete: incomplete, lapSplits: laps } };
    }
    default:
      throw new RuleError('Session type must be pushup, plank or mile.');
  }
}

/** Streak in calendar days, allowing up to two rest days between sessions. */
export function nextStreak(lastDay, today, prevStreak) {
  if (!lastDay) return 1;
  const gap = daysBetween(lastDay, today);
  if (gap <= 0) return Math.max(1, prevStreak || 0);
  if (gap <= 3) return (prevStreak || 0) + 1;
  return 1;
}

/** Personal bests from every stored session. */
export function bestsFromSessions(sessions) {
  let pr = 0, ps = 0, ks = 0, kp = 0, ms = 0, mp = 0;
  for (const s of sessions) {
    if (s.type === 'pushup' && (s.pushupReps || 0) > pr) { pr = s.pushupReps; ps = s.pushupScore ?? s.score ?? 0; }
    if (s.type === 'plank' && (s.plankSeconds || 0) > ks) { ks = s.plankSeconds; kp = s.plankScore ?? s.score ?? 0; }
    if (s.type === 'mile' && !s.mileIncomplete && (s.mileSeconds || 0) > 0 && (ms === 0 || s.mileSeconds < ms)) {
      ms = s.mileSeconds; mp = s.mileScore ?? s.score ?? 0;
    }
  }
  return {
    bestPushupReps: pr || null, bestPushupScore: ps || null,
    bestPlankSeconds: ks || null, bestPlankScore: kp || null, bestPlankDisplay: ks ? fmtSecs(ks) : null,
    bestMileSeconds: ms || null, bestMileScore: mp || null, bestMileDisplay: ms ? fmtSecs(ms) : null,
  };
}

/** Points a stored session adds to the Lancer Score (0 when it was over the daily cap). */
export function sessionPoints(s) {
  return s.scoreForRanking ?? s.score ?? 0;
}

/**
 * Lancer Score = session points + challenge and group bonuses − rank decay
 * + a one-time adjustment that keeps scores from before this rule the same.
 */
export function lancerScoreFrom(sessions, cadet) {
  const fromSessions = sessions.reduce((sum, s) => sum + sessionPoints(s), 0);
  return Math.max(0, fromSessions + (cadet.challengeBonus || 0) - (cadet.decayTotal || 0) + (cadet.scoreAdjust || 0));
}

/**
 * Rank and badges after a session. This is the one place to change how
 * tiers and badges are earned; submitSession writes whatever it returns.
 * cadet: the cadet doc with this session's bests, lancerScore, streak and
 * totalSessions already applied. sessions: all sessions including this one,
 * newest first. Returns { tier, newBadges }.
 */
export function computeProgress({ cadet, before, session, sessions }) {
  const oldTier = before.tier || 1;
  const computed = getTierFromScore({
    lancerScore: cadet.lancerScore || 0,
    bestPushupScore: cadet.bestPushupScore || 0,
    bestPlankScore: cadet.bestPlankScore || 0,
    bestMileScore: cadet.bestMileScore || 0,
    streak: cadet.streak || 0,
  }, cadet.totalSessions || 0);
  // Ranks never drop. Tier 10 is only given by the Iron check.
  const tier = Math.min(Math.max(oldTier, computed), oldTier === 10 ? 10 : 9);
  const newBadges = checkSessionBadges({ ...cadet, badges: before.badges || [] }, session, sessions);
  for (let t = oldTier + 1; t <= tier; t++) {
    for (const b of checkTierBadges(t)) {
      if (!newBadges.includes(b) && !(before.badges || []).includes(b)) newBadges.push(b);
    }
  }
  return { tier, newBadges };
}

/** Tier from scratch (after a deleted session). Iron holders stay at 10. */
export function tierFromCadet(cadet) {
  if ((cadet.badges || []).some(b => b === 'ironman_badge' || b === 'ironwoman_badge')) return 10;
  return getTierFromScore({
    lancerScore: cadet.lancerScore || 0,
    bestPushupScore: cadet.bestPushupScore || 0,
    bestPlankScore: cadet.bestPlankScore || 0,
    bestMileScore: cadet.bestMileScore || 0,
    streak: cadet.streak || 0,
  }, cadet.totalSessions || 0);
}

/** Score stored on each leaderboard. */
export function boardScores(c) {
  return {
    pushups: c.bestPushupScore || 0,
    plank: c.bestPlankScore || 0,
    mile: c.bestMileScore || 0,
    // Overall = Fitness Rating (sum of the 3 best event scores), not the points total.
    overall: fitnessRating(c),
  };
}

export function leaderboardProfileOf(c) {
  return {
    nickname: c.nickname || '',
    jrotcRank: c.jrotcRank || '',
    tier: c.tier || 1,
    gender: c.gender || 'Male',
    company: c.company || '',
    injured: c.injured || false,
  };
}

/** What other cadets may see. Age, goals and invites stay private. */
const PUBLIC_FIELDS = [
  'nickname', 'fullName', 'jrotcRank', 'gender', 'company', 'specialTeams', 'injured', 'tier', 'badges', 'ribbons',
  'lancerScore', 'challengeBonus', 'streak', 'totalSessions', 'profilePhotoUrl',
  'bestPushupReps', 'bestPushupScore', 'bestPlankSeconds', 'bestPlankScore', 'bestPlankDisplay',
  'bestMileSeconds', 'bestMileScore', 'bestMileDisplay',
];
export function publicProfileOf(c) {
  const out = {};
  for (const k of PUBLIC_FIELDS) if (c[k] !== undefined) out[k] = c[k];
  return out;
}

/** Rank decay: points to take away now (0 = none). */
export function decayAmount(c, now) {
  if (c.injured || !(c.lancerScore > 0)) return 0;
  if ((c.decayStreak || 0) >= MAX_DECAYS_IN_A_ROW) return 0;
  const last = toDate(c.lastSessionAt)?.getTime() || toDate(c.createdAt)?.getTime() || 0;
  const lastDecay = toDate(c.lastDecayAt)?.getTime() || 0;
  if (now.getTime() - last < DECAY_AFTER_DAYS * DAY_MS) return 0;
  if (now.getTime() - lastDecay < DECAY_AFTER_DAYS * DAY_MS) return 0;
  return Math.floor(c.lancerScore * DECAY_RATE);
}

// Cadet Challenge: per event group, the best percentile among the alternatives.
const CC_GROUPS = [
  ['curlUpsPercentile', 'partialCurlUpsPercentile'],
  ['shuttleRunPercentile'],
  ['vSitReachPercentile', 'sitReachPercentile'],
  ['mileRunPercentile'],
  ['pullUpsPercentile', 'rtAnglePushUpsPercentile', 'flexedArmHangPercentile'],
];
export function ccAverage(session) {
  const bests = CC_GROUPS.map(fields => {
    const present = fields.map(f => session[f]).filter(v => typeof v === 'number');
    return present.length ? Math.max(...present) : null;
  }).filter(v => v !== null);
  if (!bests.length) return null;
  return { avgPercentile: Math.round(bests.reduce((a, b) => a + b, 0) / bests.length), eventCount: bests.length };
}
