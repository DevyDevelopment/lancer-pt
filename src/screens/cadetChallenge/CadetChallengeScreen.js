import React, { useEffect, useState } from 'react';
import {
  View, Text,
  StyleSheet, FlatList, ActivityIndicator,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { getCadetChallengeSessions } from '../../firebase/firestoreService';
import { getCCPercentile, CC_LOWER_IS_BETTER, parseMileTime } from '../../data/cadetChallengePercentiles';
import { formatMileTime } from '../../data/mileScores';
import { Screen, EmptyState } from '../../components/ui';

// Each group: best-scoring alternative is used
const EVENT_GROUPS = [
  { keys: ['curlUps', 'partialCurlUps'], icon: '' },
  { keys: ['shuttleRun'], icon: '' },
  { keys: ['vSitReach', 'sitReach'], icon: '' },
  { keys: ['mileRun'], icon: '' },
  { keys: ['pullUps', 'rtAnglePushUps', 'flexedArmHang'], icon: '' },
];
const EVENT_LABELS = {
  curlUps: 'Curl-Ups', partialCurlUps: 'Partial Curl-Ups',
  shuttleRun: 'Shuttle Run',
  vSitReach: 'V-Sit Reach', sitReach: 'Sit & Reach',
  mileRun: 'Mile Run/Walk',
  pullUps: 'Pull-Ups', rtAnglePushUps: 'Rt Angle Push-Ups', flexedArmHang: 'Flexed-Arm Hang',
};
const EVENT_UNITS = {
  curlUps: 'reps', partialCurlUps: 'reps',
  shuttleRun: 'sec',
  vSitReach: 'in', sitReach: 'cm',
  mileRun: 'time',
  pullUps: 'reps', rtAnglePushUps: 'reps', flexedArmHang: 'sec',
};

export default function CadetChallengeScreen({ navigation }) {
  const { cadet } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!cadet) return;
    let cancelled = false;

    async function loadSessions() {
      setLoading(true);
      try {
        const data = await getCadetChallengeSessions(cadet.id);
        if (!cancelled) setSessions(data);
      } catch (err) {
        console.error('CadetChallenge: failed to load sessions', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadSessions();
    return () => { cancelled = true; };
  }, [cadet?.id]);

  if (!cadet) return null;

  return (
    <Screen
      title="Cadet Challenge"
      subtitle="Results entered by your instructors"
      onBack={navigation?.canGoBack?.() ? () => navigation.goBack() : undefined}
      scroll={false}
      padded={false}
    >
      <HistoryTab sessions={sessions} loading={loading} cadet={cadet} />
    </Screen>
  );
}

function HistoryTab({ sessions, loading, cadet }) {
  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={COLORS.primary} /></View>;
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon="clipboard-outline"
        title="No Cadet Challenge scores yet"
        text="Your instructor enters these after each test. Fall and spring results will show up here with your percentiles."
      />
    );
  }

  return (
    <FlatList
      data={sessions}
      keyExtractor={item => item.id}
      contentContainerStyle={{ padding: SPACING.base, paddingBottom: 80 }}
      renderItem={({ item }) => <SessionCard session={item} cadet={cadet} />}
    />
  );
}

function SessionCard({ session, cadet }) {
  const date = session.createdAt?.toDate
    ? session.createdAt.toDate().toLocaleDateString()
    : '';
  const age = session.ageAtTest || cadet.age || 16;
  // Normalise gender to exactly 'Female' or 'male' for getCCPercentile
  const rawGender = cadet.gender || '';
  const gender = rawGender.toLowerCase() === 'female' ? 'Female' : 'Male';

  // Return the raw session value for an event key, converting mileRun strings to seconds
  function resolvedValue(k) {
    const v = session[k];
    if (k === 'mileRun' && typeof v === 'string') return parseMileTime(v);
    return v;
  }

  // Build per-group percentiles — pick the alternative with the HIGHEST percentile
  const percValues = EVENT_GROUPS.map(group => {
    const best = group.keys
      .filter(k => session[k] !== undefined && session[k] !== null)
      .map(k => getCCPercentile(k, resolvedValue(k), age, gender))
      .sort((a, b) => b - a)[0];
    return best !== undefined ? best : null;
  }).filter(v => v !== null);

  const allEvents  = percValues.length === 5;
  const allAbove85 = allEvents && percValues.every(p => p >= 85);
  const allAbove50 = allEvents && percValues.every(p => p >= 50);

  // Count events at each band for the summary line
  const at85 = percValues.filter(p => p >= 85).length;
  const at50 = percValues.filter(p => p >= 50 && p < 85).length;
  const below = percValues.filter(p => p === 0).length;

  const seasonYear = [session.season, session.year].filter(Boolean).join(' ');

  return (
    <View style={styles.sessionCard}>
      <View style={styles.sessionHeader}>
        <View>
          <Text style={styles.sessionDate}>{seasonYear || 'Unknown'}</Text>
          <Text style={styles.sessionSeason}>{date}</Text>
        </View>
        <View style={styles.sessionRight}>
          {allAbove85 && (
            <View style={[styles.ribbonBadge, { backgroundColor: COLORS.primary + '33', borderColor: COLORS.primary }]}>
              <Text style={[styles.ribbonText, { color: COLORS.primary }]}>FITNESS RIBBON N-2-2</Text>
            </View>
          )}
          {allAbove50 && !allAbove85 && (
            <View style={[styles.ribbonBadge, { backgroundColor: COLORS.success + '22', borderColor: COLORS.success }]}>
              <Text style={[styles.ribbonText, { color: COLORS.success }]}>ATHLETIC RIBBON N-2-3</Text>
            </View>
          )}
          <View style={styles.bandRow}>
            {at85 > 0 && <View style={[styles.bandPip, { backgroundColor: COLORS.primary }]}><Text style={styles.bandPipText}>{at85}×85</Text></View>}
            {at50 > 0 && <View style={[styles.bandPip, { backgroundColor: COLORS.success }]}><Text style={styles.bandPipText}>{at50}×50</Text></View>}
            {below > 0 && <View style={[styles.bandPip, { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }]}><Text style={[styles.bandPipText, { color: COLORS.textDim }]}>{below}↓</Text></View>}
          </View>
          <Text style={styles.eventsLabel}>
            {allEvents ? '5 events scored' : `${percValues.length}/5 events`}
          </Text>
        </View>
      </View>

      {EVENT_GROUPS.map(group => {
        // Pick the alternative that scores the highest percentile for this cadet
        const candidates = group.keys
          .filter(k => session[k] !== undefined && session[k] !== null)
          .map(k => ({ key: k, perc: getCCPercentile(k, resolvedValue(k), age, gender) }))
          .sort((a, b) => b.perc - a.perc);
        const best = candidates[0];
        if (!best) {
          // Show N/A row for missing events
          return (
            <View key={group.keys[0]} style={styles.eventRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.eventLabel}>{EVENT_LABELS[group.keys[0]]}</Text>
                <Text style={[styles.eventValue, { color: COLORS.textDim }]}>N/A</Text>
              </View>
              <View style={[styles.percChip, { backgroundColor: COLORS.surface }]}>
                <Text style={[styles.percText, { color: COLORS.textDim }]}>—</Text>
              </View>
            </View>
          );
        }
        const key = best.key;
        const value = session[key];
        const perc = best.perc;
        const dispValue = key === 'mileRun'
          ? formatMileTime(value)
          : `${value} ${EVENT_UNITS[key]}`;
        return (
          <View key={key} style={styles.eventRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eventLabel}>{EVENT_LABELS[key]}</Text>
              <Text style={styles.eventValue}>{dispValue}</Text>
            </View>
            <View style={[
              styles.percChip,
              { backgroundColor: perc >= 85 ? COLORS.primary + '33' : perc >= 50 ? COLORS.success + '22' : COLORS.surface }
            ]}>
              <Text style={[
                styles.percText,
                { color: perc >= 85 ? COLORS.primary : perc >= 50 ? COLORS.success : COLORS.textDim }
              ]}>
                {perc >= 85 ? '85th' : perc >= 50 ? '50th' : '< 50th'}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
  emptyIcon: { fontSize: 48, marginBottom: SPACING.base },
  emptyTitle: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.text, letterSpacing: 2, marginBottom: SPACING.sm, textAlign: 'center' },
  emptyText: { fontFamily: FONTS.regular, fontSize: SIZES.base, color: COLORS.textMuted, textAlign: 'center', lineHeight: 22 },
  sessionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.base,
    marginBottom: SPACING.base,
  },
  sessionHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACING.md },
  sessionDate: { fontFamily: FONTS.subheading, fontSize: SIZES.base, color: COLORS.text },
  sessionSeason: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  sessionRight: { alignItems: 'flex-end', gap: 2 },
  ribbonBadge: {
    borderRadius: RADIUS.round,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderWidth: 1,
    marginBottom: 4,
  },
  ribbonText: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, letterSpacing: 1 },
  bandRow: { flexDirection: 'row', gap: 4, marginBottom: 2, justifyContent: 'flex-end' },
  bandPip: {
    borderRadius: RADIUS.round,
    paddingHorizontal: 6, paddingVertical: 2,
  },
  bandPipText: { fontFamily: FONTS.heading, fontSize: 12, color: COLORS.onPrimary },
  eventsLabel: { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: SPACING.sm,
  },
  eventIcon: { fontSize: 18 },
  eventLabel: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted },
  eventValue: { fontFamily: FONTS.subheading, fontSize: SIZES.base, color: COLORS.text },
  percChip: {
    borderRadius: RADIUS.round,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    minWidth: 44,
    alignItems: 'center',
  },
  percText: { fontFamily: FONTS.heading, fontSize: SIZES.sm },
});
