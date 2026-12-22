import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, TextInput, Keyboard,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { getPushupScore } from '../../data/pushupScores';
import { getPlankScore, formatPlankTime } from '../../data/plankScores';
import { getMileScore, formatMileTime, parseMileTime } from '../../data/mileScores';
import { useAuth } from '../../hooks/useAuth';

const EVENTS = [
  { key: 'pushups', label: 'Push-Ups', placeholder: 'reps (e.g. 45)', unit: 'reps', keyboardType: 'numeric' },
  { key: 'plank', label: 'Plank Hold', placeholder: 'seconds (e.g. 120)', unit: 'sec', keyboardType: 'numeric' },
  { key: 'mile', label: 'Mile Run', placeholder: 'time (e.g. 8:00 or 480)', unit: 'time', keyboardType: 'default' },
];

export default function PTCalculatorScreen({ navigation }) {
  const { cadet } = useAuth();
  const [inputs, setInputs] = useState({});
  const [results, setResults] = useState(null);

  const gender = cadet?.gender || 'Male';

  function calculate() {
    Keyboard.dismiss();
    const r = {};
    if (inputs.pushups) {
      const reps = parseInt(inputs.pushups, 10);
      if (!Number.isNaN(reps) && reps >= 0) {
        r.pushups = { reps, score: getPushupScore(reps, gender), display: `${reps} reps` };
      }
    }
    if (inputs.plank) {
      const secs = parseInt(inputs.plank, 10);
      if (!Number.isNaN(secs) && secs >= 0) {
        r.plank = { secs, score: getPlankScore(secs, gender), display: formatPlankTime(secs) };
      }
    }
    if (inputs.mile) {
      const secs = parseMileTime(inputs.mile);
      if (secs > 0) {
        r.mile = { secs, score: getMileScore(secs, gender), display: formatMileTime(secs) };
      }
    }
    const scores = Object.values(r).map(e => e.score);
    if (scores.length === 0) return; // nothing valid entered — don't render empty result
    r.total = scores.reduce((a, b) => a + b, 0);
    r.avg = Math.round(r.total / scores.length);
    setResults(r);
  }

  function getScoreColor(score) {
    if (score >= 90) return COLORS.primary;
    if (score >= 70) return COLORS.success || '#4CAF50';
    if (score >= 50) return '#FF9800';
    return COLORS.danger || '#F44336';
  }

  function getGrade(score) {
    if (score >= 100) return 'MAXED';
    if (score >= 90) return 'EXCELLENT';
    if (score >= 80) return 'GOOD';
    if (score >= 70) return 'PASSING';
    if (score >= 60) return 'MARGINAL';
    return 'NEEDS WORK';
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>PT CALCULATOR</Text>
        <Text style={styles.genderTag}>{gender.toUpperCase()}</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: 40 }}>
        <Text style={styles.subtitle}>Enter your reps/times to see your score without logging a session.</Text>

        {EVENTS.map(e => (
          <View key={e.key} style={styles.inputGroup}>
            <Text style={styles.label}>{e.label.toUpperCase()}</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                placeholder={e.placeholder}
                placeholderTextColor={COLORS.textDim}
                value={inputs[e.key] || ''}
                onChangeText={v => { setInputs(p => ({ ...p, [e.key]: v })); setResults(null); }}
                keyboardType={e.keyboardType}
              />
              {results?.[e.key] && (
                <View style={[styles.scoreChip, { backgroundColor: getScoreColor(results[e.key].score) + '33', borderColor: getScoreColor(results[e.key].score) }]}>
                  <Text style={[styles.scoreNum, { color: getScoreColor(results[e.key].score) }]}>
                    {results[e.key].score}
                  </Text>
                  <Text style={[styles.scorePts, { color: getScoreColor(results[e.key].score) }]}>pts</Text>
                </View>
              )}
            </View>
            {results?.[e.key] && (
              <Text style={styles.displayValue}>
                {results[e.key].display} · {getGrade(results[e.key].score)}
              </Text>
            )}
          </View>
        ))}

        <TouchableOpacity style={styles.calcBtn} onPress={calculate}>
          <Text style={styles.calcBtnText}>CALCULATE SCORES</Text>
        </TouchableOpacity>

        {results && (
          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>TOTAL SCORE</Text>
            <Text style={[styles.totalScore, { color: getScoreColor(results.avg) }]}>
              {results.total}
            </Text>
            <Text style={styles.totalSub}>{results.avg} avg pts per event · {getGrade(results.avg)}</Text>

            {/* Score breakdown bar */}
            <View style={styles.barBg}>
              <View style={[styles.barFill, {
                width: `${Math.min(results.avg, 100)}%`,
                backgroundColor: getScoreColor(results.avg),
              }]} />
            </View>

            {/* Benchmark markers */}
            <View style={styles.benchmarks}>
              {[
                { label: 'Passing', score: 70, color: '#FF9800' },
                { label: 'Good', score: 80, color: '#4CAF50' },
                { label: 'Excellent', score: 90, color: COLORS.primary },
              ].map(b => (
                <View key={b.label} style={styles.benchmarkItem}>
                  <View style={[styles.benchmarkDot, { backgroundColor: b.color }]} />
                  <Text style={styles.benchmarkLabel}>{b.label} ({b.score}+)</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Quick reference */}
        <Text style={[styles.label, { marginTop: SPACING.xl }]}>QUICK REFERENCE</Text>
        <View style={styles.refCard}>
          <Text style={styles.refTitle}>Push-Ups ({gender})</Text>
          <Text style={styles.refText}>
            {gender === 'Male'
              ? '60+ reps = 80pts · 64+ = 90pts · 71+ = 100pts'
              : '30+ reps = 80pts · 36+ = 90pts · 42+ = 100pts'}
          </Text>
        </View>
        <View style={styles.refCard}>
          <Text style={styles.refTitle}>Plank ({gender})</Text>
          <Text style={styles.refText}>
            {'2:15 = 80pts · 2:47 = 90pts · 3:20 = 100pts (same M/F)'}
          </Text>
        </View>
        <View style={styles.refCard}>
          <Text style={styles.refTitle}>Mile Run ({gender})</Text>
          <Text style={styles.refText}>
            {gender === 'Male'
              ? '~7:42 = 80pts · ~6:27 = 90pts · 5:00 = 120pts'
              : '~9:01 = 80pts · ~7:41 = 90pts · 6:00 = 120pts'}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: SPACING.base, paddingTop: 56,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  back: { fontFamily: FONTS.regular, color: COLORS.textMuted, fontSize: SIZES.base },
  title: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.accent, letterSpacing: 3 },
  genderTag: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.primary, letterSpacing: 2 },
  subtitle: { fontFamily: FONTS.light, fontSize: SIZES.sm, color: COLORS.textMuted, marginBottom: SPACING.xl, lineHeight: 20 },
  inputGroup: { marginBottom: SPACING.base },
  label: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2, marginBottom: SPACING.xs },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  input: {
    flex: 1, backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, color: COLORS.text,
    fontFamily: FONTS.regular, fontSize: SIZES.base, padding: SPACING.md,
  },
  scoreChip: {
    borderRadius: RADIUS.md, borderWidth: 1,
    padding: SPACING.sm, alignItems: 'center', minWidth: 60,
  },
  scoreNum: { fontFamily: FONTS.heading, fontSize: SIZES.xl },
  scorePts: { fontFamily: FONTS.light, fontSize: 10, letterSpacing: 1 },
  displayValue: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 4, letterSpacing: 1 },
  calcBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, padding: SPACING.base, alignItems: 'center', marginTop: SPACING.sm },
  calcBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text, letterSpacing: 3 },
  totalCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.lg, marginTop: SPACING.xl, alignItems: 'center',
  },
  totalLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 3, marginBottom: SPACING.xs },
  totalScore: { fontFamily: FONTS.heading, fontSize: 56 },
  totalSub: { fontFamily: FONTS.light, fontSize: SIZES.sm, color: COLORS.textMuted, marginBottom: SPACING.base },
  barBg: { width: '100%', height: 8, backgroundColor: COLORS.border, borderRadius: 4, overflow: 'hidden', marginBottom: SPACING.sm },
  barFill: { height: '100%', borderRadius: 4 },
  benchmarks: { flexDirection: 'row', gap: SPACING.base, flexWrap: 'wrap', justifyContent: 'center' },
  benchmarkItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  benchmarkDot: { width: 8, height: 8, borderRadius: 4 },
  benchmarkLabel: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textMuted },
  refCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.sm, marginBottom: SPACING.sm,
  },
  refTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.text, marginBottom: 2 },
  refText: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textMuted, letterSpacing: 0.5 },
});
