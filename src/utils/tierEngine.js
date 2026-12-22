import { TIERS } from '../constants/tiers';
import { checkTierBadges } from './badgeEngine';

/**
 * Returns the display title for a given tier number.
 * Used by RankUpModal, TierBadge, HomeScreen, PushupResultScreen.
 */
export function getTierTitle(tier, gender = 'Male') {
  if (tier === 10) return gender === 'Female' ? 'IronWoman' : 'IronMan';
  return TIERS[tier - 1]?.title || 'Squire';
}

/**
 * Returns badge IDs unlocked when moving from previousTier to currentTier.
 */
export function getTierBadgesForTier(currentTier, previousTier) {
  const newBadges = [];
  for (let t = previousTier + 1; t <= currentTier; t++) {
    const badges = checkTierBadges(t);
    newBadges.push(...badges);
  }
  return newBadges;
}
