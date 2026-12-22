// Today — the cadet's daily starting point: what to do next, how they're tracking.
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, EVENT_META, TYPE } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { listenSessions } from '../../firebase/firestoreService';
import { TIER_COLORS, fitnessRating } from '../../constants/tiers';
import RankUpModal from '../../components/RankUpModal';
import TierProgress from '../../components/TierProgress';
import RankEmblem from '../../components/RankEmblem';
import { Screen, Card, SectionHeader, StatTile, Banner, Button, ListRow, EmptyState } from '../../components/ui';

const DAY = 24 * 60 * 60 * 1000;

function sessionTime(s) {
  return s.createdAt?.toMillis?.() || s.createdAt?.toDate?.()?.getTime?.() || 0;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen({ navigation }) {
  const { cadet, refreshCadet, queuedSessions, pendingRankUp, clearPendingRankUp } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!cadet) return;
    const unsub = listenSessions(
      cadet.id,
      setSessions,
      20,
      (err) => console.warn('[Today] sessions listener error:', err.message)
    );
    return () => unsub?.();
  }, [cadet?.id]);

  async function onRefresh() {
    setRefreshing(true);
    refreshCadet();
    setRefreshing(false);
  }

  const focused = useIsFocused();

  if (!cadet) return null;

  const tier = cadet.tier || 1;
  const tierColor = TIER_COLORS[tier];
  // Rank 10 (IronMan/IronWoman) gets the gold header.
  const isIron = tier >= 10;
  const streak = cadet.streak || 0;
  const now = Date.now();
  const weekSessions = sessions.filter(s => sessionTime(s) >= now - 7 * DAY);
  const weekPts = weekSessions.reduce((sum, s) => sum + (s.score || 0), 0);
  const doneToday = new Set(sessions.filter(s => sessionTime(s) >= startOfToday()).map(s => s.type));

  // Suggest the event not done today with the lowest best score.
  const bests = {
    pushup: cadet.bestPushupScore || 0,
    plank: cadet.bestPlankScore || 0,
    mile: cadet.bestMileScore || 0,
  };
  const remaining = Object.keys(EVENT_META).filter(k => !doneToday.has(k));
  const suggested = (remaining.length ? remaining : Object.keys(EVENT_META))
    .sort((a, b) => bests[a] - bests[b])[0];
  const suggestedMeta = EVENT_META[suggested];
  const allDoneToday = remaining.length === 0;
  const name = cadet.nickname || cadet.fullName?.split(' ')[0] || 'Cadet';
  const invites = (cadet.groupInvites || []).length;

  const startEvent = (key) => navigation.navigate('Train', { screen: EVENT_META[key].route, initial: false });

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tierColor} />}
    >
      <RankUpModal
        visible={!!pendingRankUp && focused} // other tabs show their own after the score
        tier={pendingRankUp}
        gender={cadet.gender}
        onDismiss={clearPendingRankUp}
      />

      {/* Greeting */}
      <View style={[styles.greetRow, isIron && styles.greetIron]}>
        <RankEmblem tier={tier} size={52} inverted={isIron} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.greet, isIron && { color: COLORS.onPrimary }]}>{greeting()},</Text>
          <Text style={[styles.name, isIron && { color: COLORS.onPrimary }]} numberOfLines={1}>{name}</Text>
        </View>
        <View style={[styles.streak, isIron && { borderColor: COLORS.onPrimary }, streak === 0 && { opacity: 0.6 }]} accessible
          accessibilityLabel={`${streak} day streak`}>
          <Ionicons name="flame" size={20} color={isIron ? COLORS.onPrimary : streak > 0 ? COLORS.streak : COLORS.textFaint} />
          <Text style={[styles.streakNum, { color: isIron ? COLORS.onPrimary : streak > 0 ? COLORS.streak : COLORS.textDim }]}>{streak}</Text>
          <Text style={[styles.streakLabel, isIron && { color: COLORS.onPrimary }]}>day{streak === 1 ? '' : 's'}</Text>
        </View>
      </View>

      {/* Notices */}
      {queuedSessions > 0 && (
        <Banner
          icon="cloud-offline-outline"
          color={COLORS.warning}
          text={`${queuedSessions} session${queuedSessions > 1 ? 's' : ''} saved offline. They'll sync when you're back online.`}
        />
      )}
      {invites > 0 && (
        <Banner
          icon="people-outline"
          color={COLORS.secondary}
          text={`You have ${invites} group goal invite${invites > 1 ? 's' : ''}`}
          onPress={() => navigation.navigate('GroupChallenge')}
        />
      )}

      {/* Next up */}
      <Card style={{ marginTop: SPACING.xs, backgroundColor: tierColor }}>
        <Text style={[TYPE.overline, { color: COLORS.onPrimary }]}>{allDoneToday ? 'ALL 3 DONE TODAY · GO AGAIN?' : 'NEXT UP'}</Text>
        <View style={styles.nextRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.nextTitle}>{suggestedMeta.label}</Text>
            <Text style={[TYPE.caption, { color: COLORS.onPrimary }]}>
              {bests[suggested] > 0 ? `Best: ${bests[suggested]} pts` : 'No score yet'}
              {!allDoneToday && remaining.length < 3 ? ` · ${3 - remaining.length} of 3 done today` : ''}
            </Text>
          </View>
        </View>
        <Button
          title={`Start ${suggestedMeta.label.toLowerCase()}`}
          icon="play"
          color={COLORS.onPrimary}
          size="lg"
          onPress={() => startEvent(suggested)}
          style={{ marginTop: SPACING.base }}
        />
        <View style={styles.otherRow}>
          {Object.values(EVENT_META).filter(m => m.key !== suggested).map(m => (
            <TouchableOpacity key={m.key} style={styles.otherBtn} onPress={() => startEvent(m.key)}
              accessibilityRole="button" accessibilityLabel={`Start ${m.label}`}>
              <Ionicons name={m.icon} size={16} color={COLORS.onPrimary} />
              <Text style={styles.otherText}>{m.label}</Text>
              {doneToday.has(m.key) ? <Ionicons name="checkmark-circle" size={14} color={COLORS.onPrimary} /> : null}
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Lancer score + tier */}
      <Card onPress={() => navigation.navigate('Me')} label="Open your stats">
        <View style={styles.scoreRow}>
          <View>
            <Text style={TYPE.overline}>FITNESS RATING</Text>
            <Text style={[styles.lancerScore, { color: tierColor }]}>{fitnessRating(cadet)}</Text>
            <Text style={TYPE.caption}>{(cadet.lancerScore || 0).toLocaleString()} Lancer pts</Text>
          </View>
          <View style={styles.bestCol}>
            {Object.values(EVENT_META).map(m => (
              <View key={m.key} style={styles.bestRow}>
                <Ionicons name={m.icon} size={14} color={m.color} />
                <Text style={styles.bestLabel}>{m.label}</Text>
                <Text style={[styles.bestVal, { color: m.color }]}>{bests[m.key] || '—'}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ marginTop: SPACING.base }}>
          <TierProgress cadet={cadet} />
        </View>
      </Card>

      {/* This week */}
      <SectionHeader title="THIS WEEK" />
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <StatTile value={weekSessions.length} label="Sessions" />
          <StatTile value={`+${weekPts.toLocaleString()}`} label="Points" color={tierColor} />
          <StatTile value={doneToday.size + '/3'} label="Events today" color={doneToday.size === 3 ? COLORS.success : COLORS.text} />
        </View>
      </Card>

      {/* Recent */}
      <SectionHeader title="RECENT SESSIONS" action={sessions.length ? 'See all' : undefined}
        onAction={() => navigation.navigate('Me')} />
      {sessions.length === 0 ? (
        <Card>
          <EmptyState icon="fitness-outline" title="No sessions yet" text="Your first session moves you up to Cadet." />
        </Card>
      ) : sessions.slice(0, 3).map(s => {
        const m = EVENT_META[s.type] || { label: s.type, icon: 'fitness', color: COLORS.textDim };
        const t = sessionTime(s);
        return (
          <ListRow
            key={s.id}
            icon={m.icon}
            iconColor={m.color}
            title={m.label}
            subtitle={t ? relativeDay(t) : 'Recent'}
            right={`${s.score ?? 0} pts`}
          />
        );
      })}
    </Screen>
  );
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function relativeDay(t) {
  const today = startOfToday();
  if (t >= today) return 'Today';
  if (t >= today - DAY) return 'Yesterday';
  return new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginBottom: SPACING.base, marginTop: SPACING.sm },
  greetIron: { backgroundColor: COLORS.primary, borderRadius: RADIUS.xl, padding: SPACING.base },
  greet: { ...TYPE.body, color: COLORS.textDim },
  name: { fontFamily: FONTS.heading, fontSize: SIZES.xxxl, color: COLORS.text, lineHeight: 42 },
  streak: {
    alignItems: 'center', borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm,
  },
  streakNum: { fontFamily: FONTS.display, fontSize: SIZES.xl, lineHeight: 26 },
  streakLabel: { ...TYPE.caption, fontSize: 11 },

  nextRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginTop: SPACING.md },
  nextIcon: { width: 56, height: 56, borderRadius: RADIUS.round, backgroundColor: 'rgba(0,0,0,0.12)', alignItems: 'center', justifyContent: 'center' },
  nextTitle: { fontFamily: FONTS.heading, fontSize: SIZES.huge, lineHeight: 54, color: COLORS.onPrimary },
  otherRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  otherBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 44, borderRadius: RADIUS.round, backgroundColor: 'rgba(0,0,0,0.12)',
  },
  otherText: { fontFamily: FONTS.body, fontSize: SIZES.sm, color: COLORS.onPrimary, fontWeight: '700' },

  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lancerScore: { fontFamily: FONTS.display, fontSize: 56, lineHeight: 64 },
  bestCol: { gap: 6 },
  bestRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bestLabel: { ...TYPE.caption, width: 64 },
  bestVal: { fontFamily: FONTS.display, fontSize: SIZES.md, minWidth: 30, textAlign: 'right' },
});
