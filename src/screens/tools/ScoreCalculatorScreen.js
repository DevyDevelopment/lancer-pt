// Score Calculator — merges the old PT Calculator and PT Score Simulator.
// Live scoring with steppers or typed values, using the cadet's gender standards.
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, EVENT_META, TYPE, HIT } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { getPushupScore } from '../../data/pushupScores';
import { getPlankScore, formatPlankTime } from '../../data/plankScores';
import { getMileScore, formatMileTime, parseMileTime } from '../../data/mileScores';
import { Screen, Card, Segmented, SectionHeader, StatTile, ProgressBar } from '../../components/ui';

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

export function gradeFor(score) {
  if (score >= 100) return { label: 'Maxed', color: COLORS.gold };
  if (score >= 90) return { label: 'Excellent', color: COLORS.primary };
  if (score >= 80) return { label: 'Good', color: COLORS.success };
  if (score >= 70) return { label: 'Passing', color: COLORS.info };
  if (score >= 60) return { label: 'Marginal', color: COLORS.warning };
  return { label: 'Needs work', color: COLORS.danger };
}

export default function ScoreCalculatorScreen({ navigation }) {
  const { cadet } = useAuth();
  const [gender, setGender] = useState(cadet?.gender === 'Female' ? 'Female' : 'Male');
  const [reps, setReps] = useState(cadet?.bestPushupReps || 30);
  const [plankSec, setPlankSec] = useState(cadet?.bestPlankSeconds || 120);
  const [mileSec, setMileSec] = useState(cadet?.bestMileSeconds || 480);
  const [plankText, setPlankText] = useState(formatPlankTime(plankSec));
  const [mileText, setMileText] = useState(formatMileTime(mileSec));
  const [repsText, setRepsText] = useState(String(reps));

  const pushupScore = getPushupScore(reps, gender);
  const plankScore = getPlankScore(plankSec, gender);
  const mileScore = getMileScore(mileSec, gender);
  const total = pushupScore + plankScore + mileScore;
  const avg = Math.round(total / 3);
  const avgGrade = gradeFor(avg);

  const setRepsVal = v => { const n = clamp(v, 0, 150); setReps(n); setRepsText(String(n)); };
  const setPlankVal = v => { const n = clamp(v, 0, 360); setPlankSec(n); setPlankText(formatPlankTime(n)); };
  const setMileVal = v => { const n = clamp(v, 180, 1200); setMileSec(n); setMileText(formatMileTime(n)); };

  return (
    <Screen title="Score Calculator" subtitle="See your points before test day" onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}>
      <Segmented
        options={[{ key: 'Male', label: 'Male standards' }, { key: 'Female', label: 'Female standards' }]}
        value={gender}
        onChange={setGender}
      />

      <Card style={{ marginTop: SPACING.base }}>
        <View style={{ flexDirection: 'row' }}>
          <StatTile value={total} label="Total points" color={avgGrade.color} />
          <StatTile value={avg} label="Event average" />
          <StatTile value={avgGrade.label} label="Grade" color={avgGrade.color} small />
        </View>
      </Card>

      <EventStepper
        meta={EVENT_META.pushup}
        score={pushupScore}
        text={repsText}
        unit="reps"
        onText={setRepsText}
        onCommit={() => { const n = parseInt(repsText, 10); setRepsVal(Number.isNaN(n) ? reps : n); }}
        onMinus={() => setRepsVal(reps - 1)} onPlus={() => setRepsVal(reps + 1)}
        onMinusLong={() => setRepsVal(reps - 5)} onPlusLong={() => setRepsVal(reps + 5)}
        keyboardType="number-pad"
      />
      <EventStepper
        meta={EVENT_META.plank}
        score={plankScore}
        text={plankText}
        unit="m:ss"
        onText={setPlankText}
        onCommit={() => { const s = parseMileTime(plankText); s > 0 ? setPlankVal(s) : setPlankText(formatPlankTime(plankSec)); }}
        onMinus={() => setPlankVal(plankSec - 5)} onPlus={() => setPlankVal(plankSec + 5)}
        onMinusLong={() => setPlankVal(plankSec - 30)} onPlusLong={() => setPlankVal(plankSec + 30)}
      />
      <EventStepper
        meta={EVENT_META.mile}
        score={mileScore}
        text={mileText}
        unit="m:ss"
        onText={setMileText}
        onCommit={() => { const s = parseMileTime(mileText); s > 0 ? setMileVal(s) : setMileText(formatMileTime(mileSec)); }}
        // For the mile, "+" means faster (fewer seconds).
        onMinus={() => setMileVal(mileSec + 5)} onPlus={() => setMileVal(mileSec - 5)}
        onMinusLong={() => setMileVal(mileSec + 30)} onPlusLong={() => setMileVal(mileSec - 30)}
        minusLabel="Slower" plusLabel="Faster"
      />

      <Text style={[TYPE.caption, { marginTop: SPACING.xs }]}>
        Tap the value to type it. Hold − or + to jump faster. Points above 100 are extended points.
      </Text>

      <SectionHeader title={`100-POINT STANDARDS · ${gender.toUpperCase()}`} />
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <StatTile value={gender === 'Male' ? '71' : '42'} label="Push-up reps" color={COLORS.pushup} small />
          <StatTile value="3:20" label="Plank" color={COLORS.plank} small />
          <StatTile value={gender === 'Male' ? '6:00' : '7:01'} label="Mile" color={COLORS.mile} small />
        </View>
      </Card>
    </Screen>
  );
}

function EventStepper({ meta, score, text, unit, onText, onCommit, onMinus, onPlus, onMinusLong, onPlusLong, minusLabel, plusLabel, keyboardType = 'numbers-and-punctuation' }) {
  const g = gradeFor(score);
  return (
    <Card accent={meta.color}>
      <View style={styles.stepHead}>
        <Ionicons name={meta.icon} size={20} color={meta.color} />
        <Text style={styles.stepLabel}>{meta.label}</Text>
        <View style={{ flex: 1 }} />
        <Text style={[styles.stepScore, { color: meta.color }]}>{score}</Text>
        <Text style={styles.stepPts}>pts</Text>
      </View>
      <View style={styles.stepRow}>
        <TouchableOpacity style={styles.stepBtn} onPress={onMinus} onLongPress={onMinusLong} delayLongPress={350}
          accessibilityRole="button" accessibilityLabel={`${minusLabel || 'Decrease'} ${meta.label}`}>
          <Ionicons name="remove" size={24} color={COLORS.text} />
          {minusLabel ? <Text style={styles.stepBtnSub}>{minusLabel}</Text> : null}
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <TextInput
            style={styles.stepInput}
            value={text}
            onChangeText={onText}
            onBlur={onCommit}
            onSubmitEditing={onCommit}
            keyboardType={keyboardType}
            selectTextOnFocus
            accessibilityLabel={`${meta.label} value`}
          />
          <Text style={TYPE.caption}>{unit}</Text>
        </View>
        <TouchableOpacity style={styles.stepBtn} onPress={onPlus} onLongPress={onPlusLong} delayLongPress={350}
          accessibilityRole="button" accessibilityLabel={`${plusLabel || 'Increase'} ${meta.label}`}>
          <Ionicons name="add" size={24} color={COLORS.text} />
          {plusLabel ? <Text style={styles.stepBtnSub}>{plusLabel}</Text> : null}
        </TouchableOpacity>
      </View>
      <ProgressBar value={Math.min(score, 120) / 120} color={g.color} height={6} style={{ marginTop: SPACING.md }} />
      <Text style={[TYPE.caption, { color: g.color, marginTop: 6 }]}>{g.label}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  stepLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.lg, color: COLORS.text },
  stepScore: { fontFamily: FONTS.display, fontSize: SIZES.xxl },
  stepPts: { ...TYPE.caption, marginLeft: 2, alignSelf: 'flex-end', marginBottom: 6 },
  stepRow: { flexDirection: 'row', alignItems: 'center', marginTop: SPACING.md, gap: SPACING.md },
  stepBtn: {
    width: 64, minHeight: HIT + 8, borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  stepBtnSub: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.textDim },
  stepInput: {
    fontFamily: FONTS.display, fontSize: SIZES.xxxl, color: COLORS.text, textAlign: 'center',
    minWidth: 120, paddingVertical: 0,
  },
});
