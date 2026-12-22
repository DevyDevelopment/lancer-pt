import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, TYPE } from '../constants/theme';
import { TIERS, TIER_COLORS, tierChecks } from '../constants/tiers';
import { getTierTitle } from '../utils/tierEngine';
import { ProgressBar } from './ui';

// Works out what the cadet still needs for the next tier.
export function getTierProgress(cadet) {
  const tier = cadet?.tier || 1;
  const next = tier < 10 ? TIERS[tier] : null;
  if (!next) return { tier, next: null, progress: 1, needs: [] };
  const checks = tierChecks(next.id, cadet || {});
  const needs = checks.filter(c => !c.met).map(c => (c.value ? `${c.label} (${c.value})` : c.label));
  // The bar is the average progress over every requirement of the next tier.
  const progress = checks.length ? checks.reduce((a, c) => a + (c.met ? 1 : c.progress || 0), 0) / checks.length : 0;
  return { tier, next, progress, needs };
}

export default function TierProgress({ cadet, onPress, compact }) {
  const { tier, next, progress, needs } = getTierProgress(cadet);
  const color = TIER_COLORS[tier];
  const title = getTierTitle(tier, cadet?.gender);
  const Comp = onPress ? TouchableOpacity : View;
  return (
    <Comp onPress={onPress} activeOpacity={0.8} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? 'View all ranks' : undefined}>
      <View style={styles.row}>
        <Text style={[styles.label, { color }]}>Tier {tier} · {title}</Text>
        {next ? (
          <Text style={styles.next}>Next: {getTierTitle(next.id, cadet?.gender)}</Text>
        ) : (
          <Text style={[styles.next, { color: COLORS.gold }]}>Top tier</Text>
        )}
        {onPress ? <Ionicons name="chevron-forward" size={16} color={COLORS.textFaint} /> : null}
      </View>
      <ProgressBar value={progress} color={color} style={{ marginTop: SPACING.sm }} />
      {!compact && next && needs.length > 0 ? (
        <Text style={styles.needs} numberOfLines={2}>Needs {needs.join(' · ')}</Text>
      ) : null}
    </Comp>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  label: { fontFamily: FONTS.subheading, fontSize: SIZES.md, flex: 1 },
  next: { ...TYPE.caption },
  needs: { ...TYPE.caption, marginTop: SPACING.sm },
});
