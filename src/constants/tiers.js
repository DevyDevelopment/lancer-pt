// Lancer PT ranks: our own Lancer names (Squire up to Warlord, then IronMan / IronWoman).
//
// Rank = how fit you are + how consistently you train. It is NOT the running
// points total any more, so logging extra sessions can't buy a rank.
//
//   Fitness Rating = best push-up score + best plank score + best mile score
//                    (each event is scored 0–120ish from the NWDRC tables, 100 = standard)
//   Lowest event   = your weakest of the three bests (so you can't skip one)
//   Sessions       = lifetime PT sessions
//   Streak         = training days in a row, with up to 2 rest days between
//
// Ranks never drop once earned. Tier 10 (IronMan / IronWoman) goes to the
// #1 Fitness Rating of each gender, at a rating of 330 or more.

export const TIERS = [
  { id: 1,  title: 'Squire',              short: 'SQR', icon: '🔰', desc: 'Welcome to the battalion', requirements: null },
  { id: 2,  title: 'Footman',              short: 'FTM', icon: '🪖', desc: 'Log your first PT session',
    requirements: { sessions: 1 } },
  { id: 3,  title: 'Rider',  short: 'RDR', icon: '🎖️', desc: 'Try all 3 events · 150 rating · 5 sessions',
    requirements: { allEvents: true, minRating: 150, sessions: 5 } },
  { id: 4,  title: 'Lancer',             short: 'LNC', icon: '⚔️', desc: '180 rating · 50+ on every event · 12 sessions',
    requirements: { allEvents: true, minRating: 180, minEventScore: 50, sessions: 12 } },
  { id: 5,  title: 'Outrider',             short: 'OTR', icon: '🛡️', desc: '210 rating · 60+ on every event · 25 sessions',
    requirements: { allEvents: true, minRating: 210, minEventScore: 60, sessions: 25 } },
  { id: 6,  title: 'Vanguard',       short: 'VGD', icon: '🦅', desc: '240 rating · 70+ on every event · 40 sessions',
    requirements: { allEvents: true, minRating: 240, minEventScore: 70, sessions: 40 } },
  { id: 7,  title: 'Knight', short: 'KNT', icon: '⭐', desc: '270 rating · 80+ on every event · 60 sessions · 7-day streak',
    requirements: { allEvents: true, minRating: 270, minEventScore: 80, sessions: 60, streak: 7 } },
  { id: 8,  title: 'Champion',      short: 'CHP', icon: '💎', desc: '300 rating · 95+ on every event · 90 sessions · 14-day streak',
    requirements: { allEvents: true, minRating: 300, minEventScore: 95, sessions: 90, streak: 14 } },
  { id: 9,  title: 'Warlord',       short: 'WLD', icon: '🏅', desc: '330 rating · 105+ on every event · 130 sessions · 21-day streak',
    requirements: { allEvents: true, minRating: 330, minEventScore: 105, sessions: 130, streak: 21 } },
  { id: 10, title: 'IronMan',              short: 'IRON', icon: '🔥', desc: '#1 Fitness Rating of your gender · 330+ rating',
    requirements: { topLeaderboard: true, minRating: 330 } },
];

/** Fitness Rating needed to hold IronMan / IronWoman. */
export const IRON_MIN_RATING = 330;

// Black and Army gold look: steel for new cadets, rising to gold.
export const TIER_COLORS = {
  1:  '#8A8A84',
  2:  '#B5B2A6',
  3:  '#C8B68A',
  4:  '#D8C078',
  5:  '#E6C451',
  6:  '#F2C930',
  7:  '#FFCC01',
  8:  '#FFA41B',
  9:  '#F3F2EE',
  10: '#FFCC01',
};

/** Sum of the three best event scores. */
export function fitnessRating(c = {}) {
  return (c.bestPushupScore || 0) + (c.bestPlankScore || 0) + (c.bestMileScore || 0);
}

function statsOf(c = {}, sessionCount) {
  const best = [c.bestPushupScore || 0, c.bestPlankScore || 0, c.bestMileScore || 0];
  const hasAll = best.every(b => b > 0);
  return {
    rating: best.reduce((a, b) => a + b, 0),
    hasAll,
    minEvent: hasAll ? Math.min(...best) : 0,
    sessions: sessionCount ?? c.totalSessions ?? 0,
    streak: c.streak || 0,
  };
}

/**
 * What a tier asks for and how the cadet is doing on each part.
 * Returns [{ label, met, value, progress (0–1) }].
 */
export function tierChecks(tierId, cadet = {}, sessionCount) {
  const t = TIERS[tierId - 1];
  const r = t?.requirements;
  if (!r) return [];
  const s = statsOf(cadet, sessionCount);
  const out = [];
  if (r.sessions) out.push({ label: `${r.sessions}+ sessions`, met: s.sessions >= r.sessions,
    value: `${Math.min(s.sessions, r.sessions)}/${r.sessions}`, progress: Math.min(1, s.sessions / r.sessions) });
  if (r.allEvents) out.push({ label: 'All 3 events done', met: s.hasAll,
    progress: [cadet.bestPushupScore, cadet.bestPlankScore, cadet.bestMileScore].filter(v => v > 0).length / 3 });
  if (r.minRating) out.push({ label: `${r.minRating} Fitness Rating`, met: s.rating >= r.minRating,
    value: `${s.rating} now`, progress: Math.min(1, s.rating / r.minRating) });
  if (r.minEventScore) out.push({ label: `${r.minEventScore}+ pts on every event`, met: s.minEvent >= r.minEventScore,
    value: `lowest ${s.minEvent}`, progress: Math.min(1, s.minEvent / r.minEventScore) });
  if (r.streak) out.push({ label: `${r.streak}-day streak`, met: s.streak >= r.streak,
    value: `${s.streak} now`, progress: Math.min(1, s.streak / r.streak) });
  if (r.topLeaderboard) out.push({ label: '#1 Fitness Rating of your gender', met: false, progress: 0 });
  return out;
}

/**
 * Highest tier (1–9) the cadet's stats qualify for. Tier 10 is given by the
 * leaderboard check, not here.
 * @param {object} stats - { bestPushupScore, bestPlankScore, bestMileScore, streak } (lancerScore is ignored)
 * @param {number} sessionCount - total lifetime PT sessions
 */
export function getTierFromScore(stats = {}, sessionCount = 0) {
  for (let id = 9; id >= 2; id--) {
    if (tierChecks(id, stats, sessionCount).every(c => c.met)) return id;
  }
  return 1;
}
