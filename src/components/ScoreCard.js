import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../constants/theme';

export default function ScoreCard({ label, score, icon, color }) {
  return (
    <View style={[styles.card, { borderColor: color || COLORS.border }]}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={[styles.score, { color: color || COLORS.accent }]}>{score ?? '—'}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    alignItems: 'center',
    gap: 2,
  },
  icon: { fontSize: 20 },
  score: {
    fontFamily: FONTS.heading,
    fontSize: SIZES.xl,
  },
  label: {
    fontFamily: FONTS.light,
    fontSize: SIZES.xs,
    color: COLORS.textDim,
    letterSpacing: 1,
    textAlign: 'center',
  },
});
