import { TEAM_TO_BADGE, COMPANY_TO_BADGE } from '../constants/badges';

const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v.toDate === 'function') return v.toDate();
  if (typeof v === 'number' || typeof v === 'string') return new Date(v);
  return null;
}

function dayOf(s) {
  if (s.dayKey) return s.dayKey;
  const d = toDate(s.createdAt) || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function eventScore(s) {
  if (s.type === 'pushup') return s.pushupScore ?? s.score ?? 0;
  if (s.type === 'plank') return s.plankScore ?? s.score ?? 0;
  if (s.type === 'mile') return s.mileIncomplete ? 0 : (s.mileScore ?? s.score ?? 0);
  return 0;
}

/**
 * Initial badge IDs from profile teams/company.
 */
export function grantProfileBadges(teams = [], company = '') {
  const earned = ['suited_up'];
  teams.forEach(t => {
    const badge = TEAM_TO_BADGE[t];
    if (badge) earned.push(badge);
  });
  if (company && company !== 'None') {
    const badge = COMPANY_TO_BADGE[company];
    if (badge) earned.push(badge);
  }
  return [...new Set(earned)];
}

/**
 * Badges earned by a PT session. Returns only IDs the cadet doesn't have yet.
 * cadet:       the cadet doc (badges, gender, and the streak / bests AFTER this session when available)
 * session:     the session just saved
 * allSessions: every session, including this one (order doesn't matter)
 */
export function checkSessionBadges(cadet, session, allSessions = []) {
  const earned = new Set(cadet.badges || []);
  const newBadges = [];
  const grant = id => { if (!earned.has(id)) { earned.add(id); newBadges.push(id); } };

  // Make sure the current session is counted exactly once.
  const sessions = allSessions.some(s => s === session || (session.id && s.id === session.id))
    ? allSessions.slice()
    : [...allSessions, session];
  const total = sessions.length;
  const now = toDate(session.createdAt) || new Date();
  const score = eventScore(session);

  // Getting started
  if (total >= 1) grant('first_blood');
  if (score >= 100) grant('century');
  if (score >= 120) grant('perfect_day');

  // Event performance
  if ((session.pushupReps || 0) >= 75) grant('machine');
  if ((session.pushupReps || 0) >= 100) grant('iron_reps');
  if ((session.plankSeconds || 0) >= 240 && (session.plankWarnings ?? 0) === 0) grant('unbreakable');
  if ((session.plankSeconds || 0) >= 300) grant('ironwall');
  const ms = session.type === 'mile' && !session.mileIncomplete ? session.mileSeconds : 0;
  if (ms > 0) {
    const female = cadet.gender === 'Female';
    if (ms <= (female ? 420 : 360)) grant('speed_demon');
    if (ms <= (female ? 390 : 330)) grant('afterburner');
  }

  // Same-day, all 3 events
  const today = dayOf(session);
  const bestToday = { pushup: 0, plank: 0, mile: 0 };
  const doneToday = { pushup: false, plank: false, mile: false };
  for (const s of sessions) {
    if (dayOf(s) !== today || !(s.type in bestToday)) continue;
    doneToday[s.type] = true;
    bestToday[s.type] = Math.max(bestToday[s.type], eventScore(s));
  }
  if (doneToday.pushup && doneToday.plank && doneToday.mile) grant('full_kit');
  const lowToday = Math.min(bestToday.pushup, bestToday.plank, bestToday.mile);
  if (lowToday >= 100) grant('locked_in');
  if (lowToday >= 110) grant('nw_champion');
  if (lowToday >= 120) grant('triple_crown');

  // Career bests on all 3
  const career = { pushup: 0, plank: 0, mile: 0 };
  for (const s of sessions) if (s.type in career) career[s.type] = Math.max(career[s.type], eventScore(s));
  career.pushup = Math.max(career.pushup, cadet.bestPushupScore || 0);
  career.plank = Math.max(career.plank, cadet.bestPlankScore || 0);
  career.mile = Math.max(career.mile, cadet.bestMileScore || 0);
  if (Math.min(career.pushup, career.plank, career.mile) >= 100) grant('nw_standard');

  // Sessions ladder
  if (total >= 10) grant('regular');
  if (total >= 30) grant('grinder');
  if (total >= 100) grant('marathon_cadet');
  if (total >= 250) grant('veteran');

  // Streak ladder — uses the app's streak (up to 2 rest days allowed)
  const streak = cadet.streak || 0;
  if (streak >= 7) grant('weekly_warrior');
  if (streak >= 14) grant('hot_streak');
  if (streak >= 30) grant('diamond_grind');
  if (streak >= 60) grant('no_days_off');

  // Comeback Kid — 14+ days since the session before this one
  const others = sessions.filter(s => s !== session && !(session.id && s.id === session.id));
  const lastBefore = others
    .map(s => toDate(s.createdAt))
    .filter(d => d && d < now)
    .sort((a, b) => b - a)[0];
  if (lastBefore && now - lastBefore >= 14 * DAY_MS) grant('comeback_kid');

  // On the Rise — beat your best from before this week on all 3 events within 7 days
  const weekAgo = now.getTime() - 7 * DAY_MS;
  const oldBest = { pushup: 0, plank: 0, mile: 0 };
  const newBest = { pushup: 0, plank: 0, mile: 0 };
  const hasOld = { pushup: false, plank: false, mile: false };
  for (const s of sessions) {
    if (!(s.type in oldBest)) continue;
    const t = (toDate(s.createdAt) || now).getTime();
    if (t < weekAgo) { hasOld[s.type] = true; oldBest[s.type] = Math.max(oldBest[s.type], eventScore(s)); }
    else newBest[s.type] = Math.max(newBest[s.type], eventScore(s));
  }
  if (['pushup', 'plank', 'mile'].every(k => hasOld[k] && newBest[k] > oldBest[k])) grant('on_the_rise');

  return newBadges;
}

/**
 * Badges for reaching a tier.
 */
export function checkTierBadges(tier) {
  const out = [];
  if (tier >= 5) out.push('nco_corps');
  if (tier >= 8) out.push('evolved');
  if (tier >= 9) out.push('shadow_ops');
  // Tier 10 (IronMan / IronWoman) badges are handled by the leaderboard Iron check.
  return out;
}

// Cadet Challenge: for each event group, the best percentile among the alternatives.
const CC_EVENT_GROUPS = [
  ['curlUpsPercentile',   'partialCurlUpsPercentile'],
  ['shuttleRunPercentile'],
  ['vSitReachPercentile', 'sitReachPercentile'],
  ['mileRunPercentile'],
  ['pullUpsPercentile',   'rtAnglePushUpsPercentile', 'flexedArmHangPercentile'],
];

function ccGroupPercentiles(session) {
  return CC_EVENT_GROUPS.map(fields => {
    const present = fields.map(f => session[f]).filter(v => v != null);
    return present.length > 0 ? Math.max(...present) : null;
  });
}

/**
 * Cadet Challenge badges after an admin enters or updates CC scores.
 * sessions: the cadet's CC sessions, newest first.
 */
export function checkCadetChallengeBadges(cadet, sessions = []) {
  const earned = new Set(cadet.badges || []);
  const newBadges = [];
  const grant = id => { if (!earned.has(id)) { earned.add(id); newBadges.push(id); } };

  if (sessions.length >= 1) grant('challenge_accepted');

  const latest = sessions[0];
  if (latest) {
    const percs = ccGroupPercentiles(latest);
    const scored = percs.filter(v => v !== null);
    if (scored.length === 5) {
      if (scored.every(p => p >= 50)) grant('athletic_ribbon');
      if (scored.every(p => p >= 85)) { grant('fitness_ribbon'); grant('perfect_percentile'); }
    }
    // Most Improved — every event better than in the first test
    const first = sessions[sessions.length - 1];
    if (sessions.length >= 2 && first) {
      const firstPercs = ccGroupPercentiles(first);
      const improvedAll = percs.every((p, i) => p != null && firstPercs[i] != null && p > firstPercs[i]);
      if (improvedAll) grant('most_improved');
    }
  }

  return newBadges;
}
