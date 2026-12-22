import { getPushupScore } from '../data/pushupScores';
import { getPlankScore } from '../data/plankScores';
import { getMileScore } from '../data/mileScores';

export function calculateLancerScore(pushupPts, plankPts, milePts, challengeBonus = 0) {
  return (pushupPts || 0) + (plankPts || 0) + (milePts || 0) + (challengeBonus || 0);
}

export function calculateAllScores(cadet) {
  const gender = cadet.gender;
  const pushups = cadet.bestPushupReps || 0;
  const plankSecs = cadet.bestPlankSeconds || 0;
  const mileSecs = cadet.bestMileSeconds || 0;

  const pushupPts = getPushupScore(pushups, gender);
  const plankPts = getPlankScore(plankSecs, gender);
  const milePts = getMileScore(mileSecs, gender);
  const lancerScore = calculateLancerScore(pushupPts, plankPts, milePts, cadet.challengeBonus || 0);

  return { pushupPts, plankPts, milePts, lancerScore };
}

/**
 * Tie-break order: Mile → Push-ups → Plank
 */
export function compareCadets(a, b) {
  if (b.lancerScore !== a.lancerScore) return b.lancerScore - a.lancerScore;
  if (b.milePts !== a.milePts) return b.milePts - a.milePts;
  if (b.pushupPts !== a.pushupPts) return b.pushupPts - a.pushupPts;
  return b.plankPts - a.plankPts;
}
