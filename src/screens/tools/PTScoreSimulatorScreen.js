import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, TextInput,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { getPushupScore } from '../../data/pushupScores';
import { getPlankScore, formatPlankTime } from '../../data/plankScores';
import { getMileScore, formatMileTime, parseMileTime } from '../../data/mileScores';
import { getTierFromScore, TIERS, TIER_COLORS } from '../../constants/tiers';

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

export default function PTScoreSimulatorScreen() {
  const { cadet } = useAuth();
  const [gender, setGender] = useState(cadet?.gender || 'Male');
  const [pushupReps, setPushupReps] = useState(cadet?.bestPushupReps || 30);
  const [plankSec,  setPlankSec]  = useState(cadet?.bestPlankSeconds || 120);
  const [mileSec,   setMileSec]   = useState(cadet?.bestMileSeconds || 480);
  const [mileInput, setMileInput] = useState(formatMileTime(cadet?.bestMileSeconds || 480));
  const [plankInput, setPlankInput] = useState(formatPlankTime(cadet?.bestPlankSeconds || 120));

  // Live scores
  const pushupScore = getPushupScore(pushupReps, gender);
  const plankScore  = getPlankScore(plankSec, gender);
  const mileScore   = getMileScore(mileSec, gender);
  const total       = pushupScore + plankScore + mileScore;

  const tierNum = getTierFromScore({
    lancerScore: 0, // simulator doesn't factor lifetime score — just event benchmarks
    bestPushupScore: pushupScore,
    bestPlankScore: plankScore,
    bestMileScore: mileScore,
    streak: 0,
  }, 0);
  const tierData  = TIERS[tierNum - 1];
  const tierColor = TIER_COLORS[tierNum];

  function adjPushup(d) { setPushupReps(v => clamp(v + d, 0, 120)); }
  function adjPlank(d)  {
    const next = clamp(plankSec + d, 0, 360);
    setPlankSec(next);
    setPlankInput(formatPlankTime(next));
  }
  function adjMile(d) {
    const next = clamp(mileSec + d, 180, 1200);
    setMileSec(next);
    setMileInput(formatMileTime(next));
  }

  function commitMileInput(text) {
    const s = parseMileTime(text);
    if (s > 0) { setMileSec(s); setMileInput(formatMileTime(s)); }
    else setMileInput(formatMileTime(mileSec));
  }
  function commitPlankInput(text) {
    const s = parseMileTime(text); // same MM:SS format
    if (s > 0) { setPlankSec(s); setPlankInput(formatPlankTime(s)); }
    else setPlankInput(formatPlankTime(plankSec));
  }

  const isFullScore = pushupScore >= 100 && plankScore >= 100 && mileScore >= 100;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Gender toggle */}
      <View style={styles.genderRow}>
        {['Male', 'Female'].map(g => (
          <TouchableOpacity
            key={g}
            style={[styles.genderBtn, gender === g && { backgroundColor: COLORS.primary }]}
            onPress={() => setGender(g)}
          >
            <Text style={[styles.genderBtnText, gender === g && { color: COLORS.text }]}>
              {g === 'Male' ? '♂ MALE' : '♀ FEMALE'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Inputs */}
      <EventRow
        label="PUSH-UPS"
        icon="💪"
        color={COLORS.secondary}
        score={pushupScore}
        onMinus={() => adjPushup(-1)}
        onPlus={() => adjPushup(1)}
        displayValue={`${pushupReps} reps`}
        onMinusHold={() => adjPushup(-5)}
        onPlusHold={() => adjPushup(5)}
      />
      <EventRow
        label="PLANK"
        icon="🧱"
        color={COLORS.primary}
        score={plankScore}
        onMinus={() => adjPlank(-5)}
        onPlus={() => adjPlank(5)}
        displayValue={plankInput}
        editableInput
        onInputChange={setPlankInput}
        onInputBlur={() => commitPlankInput(plankInput)}
        inputPlaceholder="M:SS"
        onMinusHold={() => adjPlank(-30)}
        onPlusHold={() => adjPlank(30)}
      />
      <EventRow
        label="MILE RUN"
        icon="🏃"
        color={COLORS.success}
        score={mileScore}
        onMinus={() => adjMile(5)}    // more seconds = slower = minus on score
        onPlus={() => adjMile(-5)}
        displayValue={mileInput}
        editableInput
        onInputChange={setMileInput}
        onInputBlur={() => commitMileInput(mileInput)}
        inputPlaceholder="M:SS"
        onMinusHold={() => adjMile(30)}
        onPlusHold={() => adjMile(-30)}
        reverseLabels
      />

      {/* Totals */}
      <View style={[styles.totalCard, { borderColor: tierColor }]}>
        <View style={styles.totalRow}>
          <View style={styles.totalItem}>
            <Text style={[styles.totalScore, { color: tierColor }]}>{total}</Text>
            <Text style={styles.totalLabel}>TOTAL PTS</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.totalItem}>
            <Text style={[styles.totalScore, { color: tierColor }]}>{tierData?.icon} T{tierNum}</Text>
            <Text style={styles.totalLabel}>{tierData?.title?.toUpperCase()}</Text>
          </View>
          {isFullScore && (
            <>
              <View style={styles.divider} />
              <View style={styles.totalItem}>
                <Text style={styles.totalScore}>⭐</Text>
                <Text style={[styles.totalLabel, { color: COLORS.warning }]}>ALL 100+</Text>
              </View>
            </>
          )}
        </View>
        <Text style={styles.totalNote}>
          Based on {gender} scoring standards · Extended points apply above 100
        </Text>
      </View>

      {/* Benchmark guide */}
      <View style={styles.benchCard}>
        <Text style={styles.benchTitle}>100-POINT BENCHMARKS ({gender})</Text>
        <View style={styles.benchRow}>
          <BenchItem label="Push-ups" value={gender === 'Male' ? '71 reps' : '42 reps'} color={COLORS.secondary} />
          <BenchItem label="Plank"    value="3:20"   color={COLORS.primary} />
          <BenchItem label="Mile"     value={gender === 'Male' ? '5:58' : '6:59'} color={COLORS.success} />
        </View>
      </View>
    </ScrollView>
  );
}

function EventRow({ label, icon, color, score, onMinus, onPlus, displayValue, editableInput, onInputChange, onInputBlur, inputPlaceholder, onMinusHold, onPlusHold, reverseLabels }) {
  return (
    <View style={[styles.eventCard, { borderLeftColor: color }]}>
      <View style={styles.eventHeader}>
        <Text style={styles.eventIcon}>{icon}</Text>
        <Text style={[styles.eventLabel, { color }]}>{label}</Text>
        <View style={[styles.scorePill, { backgroundColor: color + '22', borderColor: color }]}>
          <Text style={[styles.scoreNum, { color }]}>{score}</Text>
          <Text style={[styles.scorePts, { color }]}>pts</Text>
        </View>
      </View>
      <View style={styles.adjRow}>
        <TouchableOpacity style={styles.adjBtn} onPress={onMinus} onLongPress={onMinusHold} delayLongPress={400}>
          <Text style={styles.adjBtnText}>{reverseLabels ? '▲ SLOWER' : '−'}</Text>
        </TouchableOpacity>
        {editableInput ? (
          <TextInput
            style={styles.timeInput}
            value={displayValue}
            onChangeText={onInputChange}
            onBlur={() => onInputBlur && onInputBlur()}
            placeholder={inputPlaceholder}
            placeholderTextColor={COLORS.textDim}
            keyboardType="numbers-and-punctuation"
            selectTextOnFocus
          />
        ) : (
          <Text style={styles.valueText}>{displayValue}</Text>
        )}
        <TouchableOpacity style={styles.adjBtn} onPress={onPlus} onLongPress={onPlusHold} delayLongPress={400}>
          <Text style={styles.adjBtnText}>{reverseLabels ? '▼ FASTER' : '+'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function BenchItem({ label, value, color }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={[styles.benchValue, { color }]}>{value}</Text>
      <Text style={styles.benchLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.base, paddingBottom: 60 },
  genderRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.base },
  genderBtn: {
    flex: 1, paddingVertical: 10, borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    alignItems: 'center',
  },
  genderBtnText: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.textDim, letterSpacing: 1 },
  eventCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    padding: SPACING.base, marginBottom: SPACING.sm,
    borderLeftWidth: 3,
  },
  eventHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.sm },
  eventIcon: { fontSize: 20 },
  eventLabel: { flex: 1, fontFamily: FONTS.subheading, fontSize: SIZES.sm, letterSpacing: 2 },
  scorePill: {
    flexDirection: 'row', alignItems: 'baseline', gap: 3,
    borderRadius: RADIUS.round, paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1,
  },
  scoreNum: { fontFamily: FONTS.heading, fontSize: SIZES.xl },
  scorePts: { fontFamily: FONTS.light, fontSize: SIZES.xs },
  adjRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  adjBtn: {
    backgroundColor: COLORS.surfaceAlt, borderRadius: RADIUS.sm,
    paddingHorizontal: 14, paddingVertical: 10,
    borderWidth: 1, borderColor: COLORS.border,
  },
  adjBtnText: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.text },
  valueText: { flex: 1, textAlign: 'center', fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.text },
  timeInput: {
    flex: 1, textAlign: 'center', fontFamily: FONTS.heading, fontSize: SIZES.xl,
    color: COLORS.text, borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingVertical: 4,
  },
  totalCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    padding: SPACING.base, marginTop: SPACING.sm, marginBottom: SPACING.sm,
    borderWidth: 1,
  },
  totalRow: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.xs },
  totalItem: { flex: 1, alignItems: 'center' },
  totalScore: { fontFamily: FONTS.heading, fontSize: SIZES.xxl, color: COLORS.text },
  totalLabel: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  divider: { width: 1, height: 40, backgroundColor: COLORS.border },
  totalNote: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, textAlign: 'center', marginTop: 4 },
  benchCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    padding: SPACING.base, marginTop: SPACING.xs,
  },
  benchTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2, marginBottom: SPACING.sm },
  benchRow: { flexDirection: 'row' },
  benchValue: { fontFamily: FONTS.heading, fontSize: SIZES.lg },
  benchLabel: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 2 },
});
