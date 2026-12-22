import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { TIER_COLORS } from '../constants/tiers';
import RankEmblem from './RankEmblem';
import { getTierTitle } from '../utils/tierEngine';
import { FONTS, SIZES, RADIUS } from '../constants/theme';

export default function TierBadge({ tier = 1, gender = 'Male', size = 'md' }) {
  const color = TIER_COLORS[tier] || '#9CA3AF';
  const title = getTierTitle(tier, gender);
  const isLg = size === 'lg';

  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <RankEmblem tier={tier} size={isLg ? 28 : 18} />
      <Text style={[styles.title, { color, fontSize: isLg ? SIZES.base : SIZES.xs }]}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  num: {
    fontFamily: FONTS.heading,
  },
  title: {
    fontFamily: FONTS.subheading,
    letterSpacing: 1,
  },
});
