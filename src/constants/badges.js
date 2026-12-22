// Lancer PT badges.
//
// Every badge here can be earned: the app awards it in src/utils/badgeEngine.js,
// from the profile, or an admin hands it out (adminOnly).
// `ion` is the Ionicons glyph drawn on the badge medal (components/BadgeIcon.js).
// `level` sets the medal metal: bronze, silver, gold or platinum.
// Ladders (`series` + `step`) are the same goal at harder levels.
// IDs are stored on cadet docs, so never rename an ID.

export const BADGE_LEVELS = {
  // Flat metals that sit on the black and Army gold theme. Gold is drawn with COLORS.primary.
  bronze:   { label: 'Bronze',   color: '#B08D57' },
  silver:   { label: 'Silver',   color: '#9AA4AE' },
  gold:     { label: 'Gold',     color: '#FFCC01' },
  platinum: { label: 'Platinum', color: '#F2F2EE' },
};

export const BADGE_CATEGORIES = [
  { key: 'starter',         title: 'GETTING STARTED' },
  { key: 'grind',           title: 'CONSISTENCY' },
  { key: 'performance',     title: 'PERFORMANCE' },
  { key: 'elite',           title: 'RANK & PRESTIGE' },
  { key: 'cadet_challenge', title: 'CADET CHALLENGE' },
  { key: 'battalion',       title: 'BATTALION & TEAMS' },
];

export const BADGES = {
  // ── Getting started ──
  first_blood:    { id: 'first_blood',    category: 'starter', level: 'bronze', ion: 'play',            name: 'First Rep',        desc: 'Log your first PT session' },
  suited_up:      { id: 'suited_up',      category: 'starter', level: 'bronze', ion: 'person-circle',   name: 'Suited Up',        desc: 'Finish your profile' },
  full_kit:       { id: 'full_kit',       category: 'starter', level: 'bronze', ion: 'layers',          name: 'Full Kit',         desc: 'Do all 3 events in one day' },
  century:        { id: 'century',        category: 'starter', level: 'silver', ion: 'checkmark-done',  name: 'Up to Standard',   desc: 'Score 100+ on any event' },

  // ── Consistency: sessions ladder ──
  regular:        { id: 'regular',        category: 'grind', series: 'sessions', step: 1, level: 'bronze',   ion: 'calendar',      name: 'Regular',        desc: '10 PT sessions' },
  grinder:        { id: 'grinder',        category: 'grind', series: 'sessions', step: 2, level: 'silver',   ion: 'cog',           name: 'Grinder',        desc: '30 PT sessions' },
  marathon_cadet: { id: 'marathon_cadet', category: 'grind', series: 'sessions', step: 3, level: 'gold',     ion: 'walk',          name: 'Marathon Cadet', desc: '100 PT sessions' },
  veteran:        { id: 'veteran',        category: 'grind', series: 'sessions', step: 4, level: 'platinum', ion: 'infinite',      name: 'Veteran',        desc: '250 PT sessions' },
  // ── Consistency: streak ladder (streaks allow up to 2 rest days in a row) ──
  weekly_warrior: { id: 'weekly_warrior', category: 'grind', series: 'streak', step: 1, level: 'bronze',   ion: 'flame-outline', name: 'Weekly Warrior', desc: '7-day streak' },
  hot_streak:     { id: 'hot_streak',     category: 'grind', series: 'streak', step: 2, level: 'silver',   ion: 'flame',         name: 'Hot Streak',     desc: '14-day streak' },
  diamond_grind:  { id: 'diamond_grind',  category: 'grind', series: 'streak', step: 3, level: 'gold',     ion: 'diamond',       name: 'Diamond Grind',  desc: '30-day streak' },
  no_days_off:    { id: 'no_days_off',    category: 'grind', series: 'streak', step: 4, level: 'platinum', ion: 'infinite',      name: 'No Days Off',    desc: '60-day streak' },
  // ── Consistency: improvement ──
  on_the_rise:    { id: 'on_the_rise',    category: 'grind', level: 'silver', ion: 'trending-up', name: 'On the Rise',  desc: 'Beat your old best on all 3 events within 7 days' },
  comeback_kid:   { id: 'comeback_kid',   category: 'grind', level: 'bronze', ion: 'refresh',     name: 'Comeback Kid', desc: 'Come back after 2+ weeks off' },

  // ── Performance: push-ups ──
  machine:        { id: 'machine',        category: 'performance', series: 'pushup', step: 1, level: 'silver', ion: 'barbell', name: 'Machine',     desc: '75+ push-ups in one session' },
  iron_reps:      { id: 'iron_reps',      category: 'performance', series: 'pushup', step: 2, level: 'gold',   ion: 'barbell', name: 'Iron Reps',   desc: '100 push-ups in one session' },
  // ── Performance: plank ──
  unbreakable:    { id: 'unbreakable',    category: 'performance', series: 'plank', step: 1, level: 'silver', ion: 'shield',           name: 'Unbreakable', desc: '4-minute plank with no form warnings' },
  ironwall:       { id: 'ironwall',       category: 'performance', series: 'plank', step: 2, level: 'gold',   ion: 'shield-checkmark', name: 'Ironwall',    desc: '5-minute plank' },
  // ── Performance: mile ──
  speed_demon:    { id: 'speed_demon',    category: 'performance', series: 'mile', step: 1, level: 'silver', ion: 'flash',  name: 'Speed Demon', desc: 'Sub-6:00 mile (M) / sub-7:00 (F)' },
  afterburner:    { id: 'afterburner',    category: 'performance', series: 'mile', step: 2, level: 'gold',   ion: 'rocket', name: 'Afterburner', desc: 'Sub-5:30 mile (M) / sub-6:30 (F)' },
  // ── Performance: all-round ──
  perfect_day:    { id: 'perfect_day',    category: 'performance', level: 'gold',     ion: 'locate',     name: 'Maxed Out',    desc: '120 on any single event' },
  nw_standard:    { id: 'nw_standard',    category: 'performance', series: 'allround', step: 1, level: 'silver',   ion: 'star-half',  name: 'NW Standard',  desc: '100+ best on all 3 events' },
  locked_in:      { id: 'locked_in',      category: 'performance', series: 'allround', step: 2, level: 'gold',     ion: 'lock-closed', name: 'Locked In',   desc: '100+ on all 3 events in one day' },
  nw_champion:    { id: 'nw_champion',    category: 'performance', series: 'allround', step: 3, level: 'gold',     ion: 'star',       name: 'NW Champion',  desc: '110+ on all 3 events in one day' },
  triple_crown:   { id: 'triple_crown',   category: 'performance', series: 'allround', step: 4, level: 'platinum', ion: 'trophy',     name: 'Triple Crown', desc: '120 on all 3 events in one day' },

  // ── Rank & prestige ──
  nco_corps:       { id: 'nco_corps',       category: 'elite', series: 'rank', step: 1, level: 'silver',   ion: 'chevron-up',       name: 'Outrider',        desc: 'Reach Outrider (Tier 5)' },
  evolved:         { id: 'evolved',         category: 'elite', series: 'rank', step: 2, level: 'gold',     ion: 'medal',            name: "Champion's Crest", desc: 'Reach Champion (Tier 8)' },
  shadow_ops:      { id: 'shadow_ops',      category: 'elite', series: 'rank', step: 3, level: 'platinum', ion: 'ribbon',           name: "Warlord's Seal",  desc: 'Reach Warlord (Tier 9)' },
  ironman_badge:   { id: 'ironman_badge',   category: 'elite', level: 'platinum', ion: 'trophy', name: 'IronMan',   desc: 'Hold the #1 male Fitness Rating (330+)',   gender: 'Male' },
  ironwoman_badge: { id: 'ironwoman_badge', category: 'elite', level: 'platinum', ion: 'trophy', name: 'IronWoman', desc: 'Hold the #1 female Fitness Rating (330+)', gender: 'Female' },

  // ── Cadet Challenge ──
  challenge_accepted: { id: 'challenge_accepted', category: 'cadet_challenge', level: 'bronze',   ion: 'clipboard',     name: 'Challenge Accepted', desc: 'Take your first Cadet Challenge' },
  athletic_ribbon:    { id: 'athletic_ribbon',    category: 'cadet_challenge', level: 'silver',   ion: 'ribbon-outline', name: 'Athletic Award',    desc: '50th percentile or better on all 5 events' },
  fitness_ribbon:     { id: 'fitness_ribbon',     category: 'cadet_challenge', level: 'gold',     ion: 'ribbon',        name: 'Fitness Award',      desc: '85th percentile or better on all 5 events' },
  perfect_percentile: { id: 'perfect_percentile', category: 'cadet_challenge', level: 'platinum', ion: 'sparkles',      name: 'Perfect Percentile', desc: '85th percentile on every event in one test' },
  most_improved:      { id: 'most_improved',      category: 'cadet_challenge', level: 'silver',   ion: 'stats-chart',   name: 'Most Improved',      desc: 'Improve on all 5 events from your first test' },

  // ── Battalion & teams (from profile, or admin) ──
  fitness_team:    { id: 'fitness_team',    category: 'battalion', level: 'bronze', ion: 'fitness',       name: 'Fitness Team',     desc: 'Member of the Fitness Team' },
  raider:          { id: 'raider',          category: 'battalion', level: 'bronze', ion: 'compass',       name: 'Raider',           desc: 'Member of the Raider Team' },
  marksman:        { id: 'marksman',        category: 'battalion', level: 'bronze', ion: 'locate',        name: 'Marksman',         desc: 'Member of the Marksmanship Team' },
  drone_pilot:     { id: 'drone_pilot',     category: 'battalion', level: 'bronze', ion: 'airplane',      name: 'Drone Pilot',      desc: 'Member of the Drone Team' },
  archer:          { id: 'archer',          category: 'battalion', level: 'bronze', ion: 'arrow-forward', name: 'Archer',           desc: 'Member of the Archery Team' },
  color_guard:     { id: 'color_guard',     category: 'battalion', level: 'bronze', ion: 'flag',          name: 'Color Guard',      desc: 'Member of the Color Guard Team' },
  armed_drill:     { id: 'armed_drill',     category: 'battalion', level: 'bronze', ion: 'shield-half',   name: 'Armed Drill',      desc: 'Member of the Armed Drill Team' },
  unarmed_drill:   { id: 'unarmed_drill',   category: 'battalion', level: 'bronze', ion: 'footsteps',     name: 'Unarmed Drill',    desc: 'Member of the Unarmed Drill Team' },
  sabre:           { id: 'sabre',           category: 'battalion', level: 'bronze', ion: 'git-commit',    name: 'Sabre',            desc: 'Member of the Sabre Team' },
  academic:        { id: 'academic',        category: 'battalion', level: 'bronze', ion: 'school',        name: 'Academic',         desc: 'Member of the Academic Team' },
  care_team:       { id: 'care_team',       category: 'battalion', level: 'bronze', ion: 'heart',         name: 'Care Team',        desc: 'Member of the Care Team' },
  alpha_company:   { id: 'alpha_company',   category: 'battalion', level: 'bronze', ion: 'people',        name: 'Alpha Company',    desc: 'Member of Alpha Company' },
  bravo_company:   { id: 'bravo_company',   category: 'battalion', level: 'bronze', ion: 'people',        name: 'Bravo Company',    desc: 'Member of Bravo Company' },
  battalion_staff: { id: 'battalion_staff', category: 'battalion', level: 'gold',   ion: 'star',          name: 'Battalion Staff',  desc: 'Battalion Staff member', adminOnly: true },
  comp_pt_team:    { id: 'comp_pt_team',    category: 'battalion', level: 'gold',   ion: 'trophy-outline', name: 'Comp PT Team',    desc: 'Member of the competitive PT team', adminOnly: true },
};

// Old badge IDs that were removed because nothing could award them.
// Hidden everywhere if a cadet still has one stored.
export const RETIRED_BADGES = ['untouchable', 'lancer_legend', 'lancer_pioneer', 'cc_top5', 'student_game'];

export const TEAM_TO_BADGE = {
  'Fitness Team':       'fitness_team',
  'Raider Team':        'raider',
  'Marksmanship Team':  'marksman',
  'Drone Team':         'drone_pilot',
  'Archery Team':       'archer',
  'Color Guard Team':   'color_guard',
  'Armed Drill Team':   'armed_drill',
  'Unarmed Drill Team': 'unarmed_drill',
  'Sabre Team':         'sabre',
  'Academic Team':      'academic',
  'Care Team':          'care_team',
};

export const COMPANY_TO_BADGE = {
  'Alpha Company': 'alpha_company',
  'Bravo Company': 'bravo_company',
};

/** Badges a cadet can see in their list (hides the other gender's Iron badge and locked admin-only ones). */
export function visibleBadgesFor(cadet = {}) {
  const earned = new Set(cadet.badges || []);
  return Object.values(BADGES).filter(b => {
    if (earned.has(b.id)) return true;
    if (b.adminOnly) return false;
    if (b.gender && b.gender !== (cadet.gender || 'Male')) return false;
    return true;
  });
}
