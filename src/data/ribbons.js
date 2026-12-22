// Battalion Ribbons — colors extracted from official JROTC Ribbon Poster
// Precedence: #1 = highest (wear top-left). Colors: 5-stripe [L, ML, C, MR, R]

const G  = '#3A7D44'; // JROTC Green
const GD = '#E8D800'; // Bright Yellow-Gold (official JROTC ribbon yellow)
const SL = '#A9ACAF'; // Silver/Gray
const OR = '#DF7800'; // Orange
const PU = '#6B006B'; // Purple/Magenta
const MR = '#8B2635'; // Maroon/Dark Red
const NB = '#0F186F'; // Navy Blue
const BR = '#7A5C42'; // Brown/Tan
const WH = '#F5EFE0'; // Cream/White

export const RIBBONS = {
  'heroism': {
    id: 'heroism', code: '', name: 'Medal of Heroism', shortName: 'Medal of Heroism',
    colors: [MR, WH, NB, WH, MR], precedence: 1,
    criteria: 'Awarded for an act of heroism involving risk of life.',
  },
  'superior_cadet': {
    id: 'superior_cadet', code: '', name: 'Superior Cadet Award', shortName: 'Superior Cadet',
    colors: [MR, NB, NB, NB, MR], precedence: 2,
    criteria: 'Awarded annually to 1 cadet per LET Level — highest overall excellence in Scholarship, Athletics, and Leadership.',
  },
  'N-1-1': {
    id: 'N-1-1', code: 'N-1-1', name: 'Distinguished Cadet', shortName: 'Distinguished Cadet',
    colors: [PU, SL, G, SL, PU], precedence: 3,
    criteria: 'Awarded to cadets who distinguish themselves through outstanding academic and leadership performance.',
  },
  'N-1-2': {
    id: 'N-1-2', code: 'N-1-2', name: 'Academic Excellence', shortName: 'Academic Excellence',
    colors: [G, GD, G, GD, G], precedence: 4,
    criteria: 'Awarded each semester to cadets who maintain an A average in all subjects and an A in JROTC.',
  },
  'N-1-3': {
    id: 'N-1-3', code: 'N-1-3', name: 'Academic Achievement', shortName: 'Academic Achievement',
    colors: [G, SL, GD, SL, G], precedence: 5,
    criteria: 'Awarded each semester to cadets who maintain a B average in all subjects and an A in JROTC.',
  },
  'N-1-4': {
    id: 'N-1-4', code: 'N-1-4', name: 'Perfect Attendance', shortName: 'Perfect Attendance',
    colors: [PU, SL, G, SL, PU], precedence: 6,
    criteria: 'Awarded each semester to cadets with perfect attendance in JROTC.',
  },
  'N-1-5': {
    id: 'N-1-5', code: 'N-1-5', name: 'Student Government', shortName: 'Student Government',
    colors: [GD, SL, SL, SL, GD], precedence: 7,
    criteria: 'Awarded to cadets who participate in student government (ASB, class officers, etc.).',
  },
  'N-1-6': {
    id: 'N-1-6', code: 'N-1-6', name: 'LET Service', shortName: 'LET Service',
    colors: [G, GD, SL, GD, G], precedence: 8,
    criteria: 'Awarded to cadets who complete one full school year in a JROTC LET class.',
  },
  'N-1-7': {
    id: 'N-1-7', code: 'N-1-7', name: 'Honor Roll', shortName: 'Honor Roll',
    colors: [G, G, SL, G, G], precedence: 9,
    criteria: 'Awarded each semester to cadets who make the school honor roll.',
  },
  'N-1-8': {
    id: 'N-1-8', code: 'N-1-8', name: 'Performing Arts', shortName: 'Performing Arts',
    colors: [G, PU, SL, PU, G], precedence: 10,
    criteria: 'Awarded to cadets who participate in school performing arts (band, choir, drama, etc.).',
  },
  'N-1-9': {
    id: 'N-1-9', code: 'N-1-9', name: 'Cadet Improvement', shortName: 'Cadet Improvement',
    colors: [SL, SL, PU, SL, SL], precedence: 11,
    criteria: 'Awarded to cadets who show significant improvement in overall performance during the school year.',
  },
  'N-1-10': {
    id: 'N-1-10', code: 'N-1-10', name: 'Cadet Tutor / Mentor', shortName: 'Cadet Tutor/Mentor',
    colors: [SL, PU, SL, PU, SL], precedence: 12,
    criteria: 'Awarded to cadets who serve as tutors or mentors to fellow cadets.',
  },
  'N-2-1': {
    id: 'N-2-1', code: 'N-2-1', name: 'Varsity Athletics', shortName: 'Varsity Athletics',
    colors: [GD, SL, OR, SL, GD], precedence: 13,
    criteria: 'Awarded to cadets who are members of a school varsity athletic team.',
  },
  'N-2-2': {
    id: 'N-2-2', code: 'N-2-2', name: 'JROTC Physical Fitness Award', shortName: 'Physical Fitness',
    colors: [G, OR, SL, OR, G], precedence: 14,
    criteria: 'Awarded to cadets who score at the 85th percentile or higher on the Cadet Challenge.',
    autoGrant: true,
  },
  'N-2-3': {
    id: 'N-2-3', code: 'N-2-3', name: 'JROTC Athletics', shortName: 'JROTC Athletics',
    colors: [SL, SL, OR, SL, SL], precedence: 15,
    criteria: 'Awarded to cadets who score at the 50th–84th percentile on the Cadet Challenge.',
    autoGrant: true,
  },
  'N-2-4': {
    id: 'N-2-4', code: 'N-2-4', name: 'APFT Achievement', shortName: 'APFT Achievement',
    colors: [GD, G, OR, G, GD], precedence: 16,
    criteria: 'Awarded to cadets who pass all three Army Physical Fitness Test events.',
    autoGrant: true,
  },
  'N-2-5': {
    id: 'N-2-5', code: 'N-2-5', name: 'Community Athletics', shortName: 'Community Athletics',
    colors: [G, SL, OR, SL, G], precedence: 17,
    criteria: 'Awarded to cadets who participate in community athletic programs outside of school.',
  },
  'N-3-1': {
    id: 'N-3-1', code: 'N-3-1', name: 'DAI/SAI Instructor Leadership', shortName: 'Instructor Leadership',
    colors: [GD, OR, GD, OR, GD], precedence: 18,
    criteria: 'Awarded annually to one cadet per LET Level who displayed the highest degree of leadership as recognized by the SAI/DAI.',
  },
  'N-3-2': {
    id: 'N-3-2', code: 'N-3-2', name: 'Personal Appearance', shortName: 'Personal Appearance',
    colors: [G, OR, OR, OR, G], precedence: 19,
    criteria: 'Awarded to cadets who consistently maintain outstanding personal appearance in uniform.',
  },
  'N-3-3': {
    id: 'N-3-3', code: 'N-3-3', name: 'Proficiency', shortName: 'Proficiency',
    colors: [OR, OR, GD, OR, OR], precedence: 20,
    criteria: 'Awarded to cadets who demonstrate proficiency in JROTC curriculum and skills.',
  },
  'N-3-4': {
    id: 'N-3-4', code: 'N-3-4', name: 'Drill Team', shortName: 'Drill Team',
    colors: [G, OR, GD, OR, G], precedence: 21,
    criteria: 'Awarded to cadets who are members of the battalion drill team.',
  },
  'N-3-5': {
    id: 'N-3-5', code: 'N-3-5', name: 'Orienteering', shortName: 'Orienteering',
    colors: [GD, GD, G, GD, GD], precedence: 22,
    criteria: 'Awarded to cadets who participate in orienteering competitions.',
  },
  'N-3-6': {
    id: 'N-3-6', code: 'N-3-6', name: 'Color Guard', shortName: 'Color Guard',
    colors: [SL, G, G, G, SL], precedence: 23,
    criteria: 'Awarded to cadets who are members of the battalion color guard.',
  },
  'N-3-7': {
    id: 'N-3-7', code: 'N-3-7', name: 'Rifle Team', shortName: 'Rifle Team',
    colors: [SL, G, OR, G, SL], precedence: 24,
    criteria: 'Awarded to cadets who are members of the battalion rifle/marksmanship team.',
  },
  'N-3-8': {
    id: 'N-3-8', code: 'N-3-8', name: 'Adventure Training', shortName: 'Adventure Training',
    colors: [OR, G, SL, G, OR], precedence: 25,
    criteria: 'Awarded to cadets who complete adventure training activities.',
  },
  'N-3-9': {
    id: 'N-3-9', code: 'N-3-9', name: 'Commendation', shortName: 'Commendation',
    colors: [MR, GD, SL, GD, MR], precedence: 26,
    criteria: 'Awarded to cadets who receive a commendation from their chain of command.',
  },
  'N-3-10': {
    id: 'N-3-10', code: 'N-3-10', name: 'Good Conduct', shortName: 'Good Conduct',
    colors: [PU, SL, PU, SL, PU], precedence: 27,
    criteria: 'Awarded to cadets who maintain exemplary conduct throughout the school year.',
  },
  'N-3-11': {
    id: 'N-3-11', code: 'N-3-11', name: 'JCLC', shortName: 'JCLC',
    colors: [OR, PU, OR, PU, OR], precedence: 28,
    criteria: 'Awarded to cadets who attend Junior Cadet Leadership Challenge (JCLC).',
  },
  'N-3-12': {
    id: 'N-3-12', code: 'N-3-12', name: 'Unit Award', shortName: 'Unit Award',
    colors: [OR, PU, OR, PU, OR], precedence: 29,
    criteria: 'Unit-specific award determined by battalion command.',
  },
  'N-3-13': {
    id: 'N-3-13', code: 'N-3-13', name: 'Unit Award II', shortName: 'Unit Award II',
    colors: [PU, OR, SL, OR, PU], precedence: 30,
    criteria: 'Unit-specific award determined by battalion command.',
  },
  'N-3-14': {
    id: 'N-3-14', code: 'N-3-14', name: 'Cyber Patriot', shortName: 'Cyber Patriot',
    colors: [BR, SL, G, SL, BR], precedence: 31,
    criteria: 'Awarded to cadets who participate in the CyberPatriot program.',
  },
  'N-3-15': {
    id: 'N-3-15', code: 'N-3-15', name: 'Sabre Team', shortName: 'Sabre Team',
    colors: [SL, SL, G, SL, SL], precedence: 32,
    criteria: 'Awarded to cadets who are members of the battalion sabre team.',
  },
  'N-4-1': {
    id: 'N-4-1', code: 'N-4-1', name: 'Parade', shortName: 'Parade',
    colors: [OR, BR, G, BR, OR], precedence: 33,
    criteria: 'Awarded to cadets who participate in official parades.',
  },
  'N-4-2': {
    id: 'N-4-2', code: 'N-4-2', name: 'Recruiting', shortName: 'Recruiting',
    colors: [G, OR, BR, OR, G], precedence: 34,
    criteria: 'Awarded to cadets who actively assist with JROTC recruiting efforts.',
  },
  'N-4-3': {
    id: 'N-4-3', code: 'N-4-3', name: 'Community Service', shortName: 'Community Service',
    colors: [BR, OR, G, OR, BR], precedence: 35,
    criteria: 'Awarded for completing at least 20 hours of community service.',
  },
  'N-4-4': {
    id: 'N-4-4', code: 'N-4-4', name: 'Outstanding Community Service', shortName: 'Outstanding Comm. Svc.',
    colors: [SL, BR, OR, BR, SL], precedence: 36,
    criteria: 'Awarded for outstanding community service contributions.',
  },
  'N-4-5': {
    id: 'N-4-5', code: 'N-4-5', name: 'Fund Raiser', shortName: 'Fund Raiser',
    colors: [OR, OR, SL, OR, OR], precedence: 37,
    criteria: 'Awarded to cadets who participate in battalion fund raising activities.',
  },
  'N-4-6': {
    id: 'N-4-6', code: 'N-4-6', name: 'Service Learning', shortName: 'Service Learning',
    colors: [PU, PU, PU, PU, PU], precedence: 38,
    criteria: 'Awarded to cadets who complete service learning projects.',
  },
  'N-4-7': {
    id: 'N-4-7', code: 'N-4-7', name: 'Excellent Staff Performance', shortName: 'Excellent Staff',
    colors: [SL, PU, PU, PU, SL], precedence: 39,
    criteria: 'Awarded to staff cadets who demonstrate excellent performance in their assigned duties.',
  },
  'lancer_bn': {
    id: 'lancer_bn', code: 'LBN', name: 'Battalion Commendation', shortName: 'Bn. Commendation',
    colors: [GD, OR, SL, PU, PU], precedence: 40,
    criteria: 'Awarded by the battalion command for exceptional contributions to the battalion.',
  },
};

// All ribbon IDs sorted by precedence (1 = highest)
export const RIBBON_ORDER = Object.values(RIBBONS)
  .sort((a, b) => a.precedence - b.precedence)
  .map(r => r.id);

// Returns earned ribbons sorted by precedence
export function getSortedRibbons(ribbonMap = {}) {
  return RIBBON_ORDER
    .filter(id => ribbonMap[id])
    .map(id => ({ ...RIBBONS[id], count: ribbonMap[id] }));
}

// Lamp (device) colors for multiple awards
export const LAMP_COLORS = { bronze: '#CD7F32', silver: '#C0C0C0', gold: '#FFD700' };

export function getLampForCount(count) {
  if (count <= 1) return null;
  const map = {
    2: [LAMP_COLORS.bronze],
    3: [LAMP_COLORS.silver],
    4: [LAMP_COLORS.gold],
    5: [LAMP_COLORS.gold, LAMP_COLORS.bronze],
    6: [LAMP_COLORS.gold, LAMP_COLORS.silver],
    7: [LAMP_COLORS.gold, LAMP_COLORS.gold],
    8: [LAMP_COLORS.gold, LAMP_COLORS.gold, LAMP_COLORS.bronze],
  };
  return map[Math.min(count, 8)] || map[8];
}
