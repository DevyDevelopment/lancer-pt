// Train — pick an event, or open the tools.
import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, EVENT_META, TYPE } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { useFitnessTest, loadTest } from '../../fitnessTest/flow';
import { Screen, SectionHeader, ListRow } from '../../components/ui';

const EVENT_DESC = {
  pushup: 'Spoken cadence · AI rep count · up to 6 minutes',
  plank: 'Form timer with camera · voice coaching',
  mile: 'GPS tracked · lap splits · stops at 1 mile',
};

export default function PTMenuScreen({ navigation }) {
  const { cadet } = useAuth();
  const test = useFitnessTest();
  // Bring back a test that was cut off when the app closed.
  useEffect(() => { loadTest(cadet?.id); }, [cadet?.id]);

  const pbs = {
    pushup: { value: cadet?.bestPushupReps ? `${cadet.bestPushupReps} reps` : null, score: cadet?.bestPushupScore },
    plank: { value: cadet?.bestPlankDisplay || null, score: cadet?.bestPlankScore },
    mile: { value: cadet?.bestMileDisplay || null, score: cadet?.bestMileScore },
  };

  return (
    <Screen title="Train" subtitle="Choose an event to start a scored session">
      {Object.values(EVENT_META).map(m => (
        <TouchableOpacity
          key={m.key}
          style={styles.tile}
          onPress={() => navigation.navigate(m.route)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`${m.label}. ${EVENT_DESC[m.key]}`}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.tileTitle}>{m.label}</Text>
            <Text style={styles.tileDesc}>{EVENT_DESC[m.key]}</Text>
          </View>
          <View style={styles.pbCol}>
            <Text style={styles.pbLabel}>BEST</Text>
            <Text style={[styles.pbValue, !pbs[m.key].value && { color: COLORS.textDim }]}>{pbs[m.key].value || '—'}</Text>
            {pbs[m.key].value ? <Text style={styles.pbPts}>{pbs[m.key].score || 0} pts</Text> : null}
          </View>
        </TouchableOpacity>
      ))}

      <TouchableOpacity
        style={[styles.tile, styles.testTile]}
        onPress={() => navigation.navigate('FitnessTest')}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.tileTitle, { color: COLORS.onPrimary }]}>Fitness test</Text>
          <Text style={[styles.tileDesc, { color: COLORS.onPrimary }]}>
            {test ? 'In progress. Tap to go back to it.' : 'All three events, 5 minute rests, one score'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={24} color={COLORS.onPrimary} />
      </TouchableOpacity>

      {cadet?.isCompPT && (
        <>
          <SectionHeader title="TEAM" />
          <ListRow
            icon="trophy-outline"
            iconColor={COLORS.compPT}
            title="Comp PT team"
            subtitle="Log practices and competitions, track team scores"
            onPress={() => navigation.navigate('CompPT')}
          />
        </>
      )}

      <SectionHeader title="TOOLS" />
      <ListRow
        icon="calculator-outline"
        iconColor={COLORS.tools}
        title="Score calculator"
        subtitle="See your points for any reps or time"
        onPress={() => navigation.navigate('ScoreCalculator')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.base,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl,
    paddingVertical: SPACING.lg, paddingHorizontal: SPACING.lg, marginBottom: SPACING.sm, minHeight: 112,
  },
  testTile: { backgroundColor: COLORS.primary },
  tileTitle: { fontFamily: FONTS.heading, fontSize: SIZES.xxxl, lineHeight: 42, color: COLORS.text },
  tileDesc: { ...TYPE.caption, fontSize: SIZES.sm, marginTop: 2, lineHeight: 18 },
  pbCol: { alignItems: 'flex-end', minWidth: 72 },
  pbLabel: { ...TYPE.overline },
  pbValue: { fontFamily: FONTS.display, fontSize: SIZES.xxl, lineHeight: 34, color: COLORS.primary },
  pbPts: { ...TYPE.caption },
});
