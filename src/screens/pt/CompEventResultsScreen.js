/**
 * CompEventResultsScreen — Read-only view of a saved competition event.
 *
 * route.params:
 *   event: CompEvent object from Firestore
 *   compPTCadets?: array for admin edit (passed through from parent)
 */
import React, { useLayoutEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { formatPlankTime } from '../../data/plankScores';
import { formatMileTime } from '../../data/mileScores';
import { deleteCompEvent } from '../../firebase/firestoreService';
import { useAuth } from '../../hooks/useAuth';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(str) {
  if (!str) return '';
  const d = new Date(str + 'T12:00:00');
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

function TrendArrow({ current, prev }) {
  if (prev == null || prev === 0) return <Text style={arrow.neutral}>—</Text>;
  if (current > prev)  return <Text style={arrow.up}>↑</Text>;
  if (current < prev)  return <Text style={arrow.down}>↓</Text>;
  return <Text style={arrow.neutral}>—</Text>;
}

const arrow = StyleSheet.create({
  up:      { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.success },
  down:    { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.danger },
  neutral: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.textDim },
});

// ─── Member Result Row ────────────────────────────────────────────────────────

function MemberResultRow({ member, prevScore, accentColor }) {
  return (
    <View style={memberRow.container}>
      {/* Name + trend */}
      <View style={memberRow.nameBlock}>
        <Text style={memberRow.name} numberOfLines={1}>{member.name || member.fullName}</Text>
        <Text style={memberRow.gender}>{member.gender}</Text>
      </View>

      {/* Event score chips */}
      <View style={memberRow.scoresBlock}>
        <View style={[memberRow.chip, { borderColor: COLORS.secondary + '55' }]}>
          <Text style={[memberRow.chipVal, { color: COLORS.secondary }]}>
            {member.pushupScore != null ? member.pushupScore : '—'}
          </Text>
          <Text style={memberRow.chipLbl}>PU</Text>
        </View>
        <View style={[memberRow.chip, { borderColor: COLORS.primary + '55' }]}>
          <Text style={[memberRow.chipVal, { color: COLORS.primary }]}>
            {member.plankScore != null ? member.plankScore : '—'}
          </Text>
          <Text style={memberRow.chipLbl}>PL</Text>
        </View>
        <View style={[memberRow.chip, { borderColor: COLORS.success + '55' }]}>
          <Text style={[memberRow.chipVal, { color: COLORS.success }]}>
            {member.mileScore != null ? member.mileScore : '—'}
          </Text>
          <Text style={memberRow.chipLbl}>MI</Text>
        </View>
      </View>

      {/* Total + arrow */}
      <View style={memberRow.totalBlock}>
        <Text style={[memberRow.total, { color: accentColor }]}>{member.totalScore ?? 0}</Text>
        <TrendArrow current={member.totalScore ?? 0} prev={prevScore} />
      </View>
    </View>
  );
}

const memberRow = StyleSheet.create({
  container: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: SPACING.xs, paddingHorizontal: SPACING.sm,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
    gap: SPACING.xs,
  },
  nameBlock:  { flex: 1.4, minWidth: 0 },
  name:       { fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.text },
  gender:     { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
  scoresBlock:{ flex: 1.8, flexDirection: 'row', gap: 3 },
  chip:       { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 4, paddingVertical: 3 },
  chipVal:    { fontFamily: FONTS.heading, fontSize: SIZES.xs },
  chipLbl:    { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 0.5 },
  totalBlock: { width: 52, alignItems: 'center' },
  total:      { fontFamily: FONTS.heading, fontSize: SIZES.base },
});

// ─── Raw Times Subrow ─────────────────────────────────────────────────────────

function RawTimesRow({ member }) {
  const parts = [];
  if (member.pushupReps  != null) parts.push(`${member.pushupReps} reps`);
  if (member.plankSeconds != null) parts.push(formatPlankTime(member.plankSeconds));
  if (member.mileSeconds  != null) parts.push(formatMileTime(member.mileSeconds));
  if (!parts.length) return null;
  return (
    <Text style={rawRow.text}>{parts.join('  ·  ')}</Text>
  );
}

const rawRow = StyleSheet.create({
  text: {
    fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim,
    paddingHorizontal: SPACING.sm, paddingBottom: SPACING.xs,
  },
});

// ─── Team Section ─────────────────────────────────────────────────────────────

function TeamBlock({ teamData, prevScores, accentColor, isWinner }) {
  return (
    <View style={[teamBlock.container, { borderColor: accentColor + (isWinner ? 'CC' : '44') }]}>
      <View style={[teamBlock.header, isWinner && { backgroundColor: accentColor + '22' }]}>
        <View style={{ flex: 1 }}>
          <Text style={[teamBlock.name, { color: accentColor }]}>{teamData.name}</Text>
          {isWinner && <Text style={[teamBlock.winnerTag, { color: accentColor }]}>WINNER</Text>}
        </View>
        <Text style={[teamBlock.total, { color: accentColor }]}>{teamData.total} pts</Text>
      </View>

      {/* Column headers */}
      <View style={teamBlock.colHeaders}>
        <Text style={[teamBlock.colHdr, { flex: 1.4 }]}>CADET</Text>
        <Text style={[teamBlock.colHdr, { flex: 1.8, textAlign: 'center' }]}>PU · PL · MI</Text>
        <Text style={[teamBlock.colHdr, { width: 52, textAlign: 'center' }]}>TTL ↑↓</Text>
      </View>

      {teamData.members.map((m, i) => (
        <View key={m.uid ?? `custom_${i}`}>
          <MemberResultRow
            member={m}
            prevScore={m.uid ? (prevScores?.[m.uid] ?? null) : null}
            accentColor={accentColor}
          />
          <RawTimesRow member={m} />
        </View>
      ))}
    </View>
  );
}

const teamBlock = StyleSheet.create({
  container: {
    borderWidth: 1.5, borderRadius: RADIUS.lg,
    backgroundColor: COLORS.surface, marginBottom: SPACING.base, overflow: 'hidden',
  },
  header: {
    flexDirection: 'row', alignItems: 'center',
    padding: SPACING.base, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  name:     { fontFamily: FONTS.heading, fontSize: SIZES.xl, letterSpacing: 2 },
  winnerTag:{ fontFamily: FONTS.subheading, fontSize: SIZES.xs, letterSpacing: 1, marginTop: 2 },
  total:    { fontFamily: FONTS.heading, fontSize: SIZES.xxxl },
  colHeaders:{ flexDirection: 'row', paddingHorizontal: SPACING.sm, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  colHdr: { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1.5 },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function CompEventResultsScreen({ navigation, route }) {
  const { event, compPTCadets = [] } = route.params || {};
  const { cadet } = useAuth();
  const isAdmin = cadet?.isAdmin;

  const confirmDelete = useCallback(() => {
    if (!event) return;
    Alert.alert(
      'Delete Competition',
      `Remove "${event.name}" from all records? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            try {
              await deleteCompEvent(event.id);
              navigation.goBack();
            } catch {
              Alert.alert('Error', 'Could not delete competition.');
            }
          },
        },
      ]
    );
  }, [event, navigation]);

  useLayoutEffect(() => {
    if (!isAdmin) return;
    navigation.setOptions({
      headerRight: () => (
        <View style={{ flexDirection: 'row', marginRight: SPACING.sm }}>
          <TouchableOpacity
            style={{ marginRight: SPACING.base }}
            onPress={() => navigation.navigate('CompEvent', { existing: event, compPTCadets })}
          >
            <Text style={{ fontFamily: FONTS.regular, fontSize: SIZES.base, color: COLORS.primary }}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={confirmDelete}>
            <Text style={{ fontFamily: FONTS.regular, fontSize: SIZES.base, color: COLORS.danger }}>Delete</Text>
          </TouchableOpacity>
        </View>
      ),
    });
  }, [isAdmin, event, confirmDelete, compPTCadets, navigation]);

  if (!event) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Competition data not found.</Text>
      </View>
    );
  }

  const t1 = event.team1 || { name: 'Team 1', members: [], total: 0 };
  const t2 = event.team2 || { name: 'Team 2', members: [], total: 0 };
  const isTie = t1.total === t2.total;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: SPACING.base, paddingBottom: 60 }}>

      {/* Competition header */}
      <Text style={styles.eventName}>{event.name}</Text>
      <Text style={styles.eventDate}>{formatDate(event.date)}</Text>

      {/* Score banner */}
      <View style={[styles.scoreBanner,
        { borderColor: isTie ? COLORS.border : (event.winner === 'team1' ? '#4FC3F7' : '#FF8A65') }
      ]}>
        <View style={styles.scoreTeam}>
          <Text style={styles.scoreTeamName}>{t1.name}</Text>
          <Text style={[styles.scoreVal, event.winner === 'team1' && { color: '#4FC3F7' }]}>{t1.total}</Text>
        </View>
        <View style={styles.scoreVs}>
          <Text style={styles.vsText}>VS</Text>
          <Text style={styles.vsSubText}>
            {isTie
              ? 'TIE'
              : `${event.winner === 'team1' ? t1.name : t2.name} wins`}
          </Text>
        </View>
        <View style={styles.scoreTeam}>
          <Text style={styles.scoreTeamName}>{t2.name}</Text>
          <Text style={[styles.scoreVal, event.winner === 'team2' && { color: '#FF8A65' }]}>{t2.total}</Text>
        </View>
      </View>

      {/* Legend */}
      <View style={styles.legend}>
        <Text style={[styles.legendItem, { color: COLORS.success }]}>↑ improved</Text>
        <Text style={[styles.legendItem, { color: COLORS.danger }]}>↓ declined</Text>
        <Text style={[styles.legendItem, { color: COLORS.textDim }]}>— no prior data</Text>
      </View>

      {/* Teams */}
      <TeamBlock
        teamData={t1}
        prevScores={event.prevScores}
        accentColor="#4FC3F7"
        isWinner={event.winner === 'team1'}
      />
      <TeamBlock
        teamData={t2}
        prevScores={event.prevScores}
        accentColor="#FF8A65"
        isWinner={event.winner === 'team2'}
      />

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { fontFamily: FONTS.regular, color: COLORS.textDim },

  eventName: {
    fontFamily: FONTS.heading, fontSize: SIZES.xxl, color: COLORS.text,
    letterSpacing: 2, marginBottom: SPACING.xs,
  },
  eventDate: {
    fontFamily: FONTS.light, fontSize: SIZES.sm, color: COLORS.textDim,
    letterSpacing: 1, marginBottom: SPACING.base,
  },

  scoreBanner: {
    flexDirection: 'row', backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md, borderWidth: 2,
    padding: SPACING.base, marginBottom: SPACING.sm, alignItems: 'center',
  },
  scoreTeam:     { flex: 1, alignItems: 'center' },
  scoreTeamName: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  scoreVal:      { fontFamily: FONTS.heading, fontSize: SIZES.xxxl, color: COLORS.text },
  scoreVs:       { alignItems: 'center', paddingHorizontal: SPACING.sm },
  vsText:        { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2 },
  vsSubText:     { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 2 },

  legend: {
    flexDirection: 'row', gap: SPACING.base, marginBottom: SPACING.base,
    paddingHorizontal: SPACING.xs,
  },
  legendItem: { fontFamily: FONTS.light, fontSize: SIZES.xs, letterSpacing: 0.5 },
});
