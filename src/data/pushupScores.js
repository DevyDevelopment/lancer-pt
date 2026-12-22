// NWDRC PST Push-up scoring tables (cadenced push-ups)
// Source: Chapter 6 - Physical Strength document
// Male 100-pt threshold: 71 reps | Female 100-pt threshold: 42 reps
// Extended points: +1 per rep above 100-pt threshold with no maximum, as the chart says

export const PUSHUP_SCORES_MALE = {
  // Base table (0–71 reps → score)
  71: 100, 70: 99, 69: 97, 68: 96, 67: 94, 66: 93, 65: 92, 64: 90, 63: 89, 62: 88,
  61: 86, 60: 85, 59: 83, 58: 82, 57: 81, 56: 79, 55: 78, 54: 77, 53: 75, 52: 74,
  51: 72, 50: 71, 49: 70, 48: 68, 47: 67, 46: 66, 45: 64, 44: 63, 43: 61, 42: 60,
  41: 59, 40: 57, 39: 56, 38: 54, 37: 53, 36: 52, 35: 50, 34: 49, 33: 47, 32: 46,
  31: 44, 30: 43, 29: 41, 28: 40, 27: 39, 26: 37, 25: 36, 24: 34, 23: 33, 22: 31,
  21: 30, 20: 29, 19: 27, 18: 26, 17: 24, 16: 23, 15: 21, 14: 20, 13: 19, 12: 17,
  11: 16, 10: 14, 9: 13, 8: 11, 7: 10, 6: 9, 5: 7, 4: 6, 3: 4, 2: 3, 1: 1, 0: 0,
};

export const PUSHUP_SCORES_FEMALE = {
  // Base table (0–42 reps → score)
  42: 100, 41: 99, 40: 97, 39: 95, 38: 93, 37: 91, 36: 90, 35: 88, 34: 86, 33: 84,
  32: 83, 31: 81, 30: 79, 29: 77, 28: 76, 27: 74, 26: 72, 25: 70, 24: 69, 23: 67,
  22: 65, 21: 63, 20: 62, 19: 60, 18: 58, 17: 57, 16: 55, 15: 53, 14: 49, 13: 46,
  12: 42, 11: 39, 10: 35, 9: 32, 8: 28, 7: 25, 6: 21, 5: 18, 4: 14, 3: 11, 2: 7,
  1: 4, 0: 0,
};

export const PUSHUP_100PT_REPS_MALE = 71;
export const PUSHUP_100PT_REPS_FEMALE = 42;

// The database rules refuse scores over 200. At one rep every 3 seconds for
// 6 minutes nobody can get there, so this only catches bad input.
const MAX_SAVED_SCORE = 200;

export function getPushupScore(reps, gender) {
  const female = gender === 'Female';
  const top = female ? PUSHUP_100PT_REPS_FEMALE : PUSHUP_100PT_REPS_MALE;
  const n = Math.floor(reps);
  if (!(n > 0)) return 0;
  if (n > top) return Math.min(MAX_SAVED_SCORE, 100 + n - top);
  return (female ? PUSHUP_SCORES_FEMALE : PUSHUP_SCORES_MALE)[n];
}
