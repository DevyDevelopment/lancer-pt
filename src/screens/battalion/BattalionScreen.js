// Battalion — everything shared across the unit: news, challenges, goals, events.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, TYPE } from '../../constants/theme';
import { BRAND } from '../../constants/brand';
import { useAuth } from '../../hooks/useAuth';
import {
  listenChallenges, getAdminConfig, getBattalionStats, claimChallenge,
  listenGroupChallenges, listenUpcomingEvents,
} from '../../firebase/firestoreService';
import { CATEGORY_COLORS } from '../../data/calendarEvents';
import {
  Screen, Card, SectionHeader, StatTile, Banner, Button, ProgressBar, EmptyState, Sheet, useToast, IconButton,
} from '../../components/ui';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function BattalionScreen({ navigation }) {
  const { cadet, refreshCadet } = useAuth();
  const toast = useToast();
  const [challenges, setChallenges] = useState([]);
  const [groupChallenges, setGroupChallenges] = useState([]);
  const [events, setEvents] = useState([]);
  const [config, setConfig] = useState(null);
  const [stats, setStats] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [claiming, setClaiming] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!cadet) return;
    load();
    const u1 = listenChallenges(setChallenges);
    const u2 = listenGroupChallenges(setGroupChallenges);
    const u3 = listenUpcomingEvents(setEvents, 4);
    return () => { u1?.(); u2?.(); u3?.(); };
  }, [cadet?.id]);

  async function load() {
    try {
      const [c, s] = await Promise.all([getAdminConfig(), getBattalionStats()]);
      setConfig(c);
      setStats(s);
    } catch (e) {
      console.warn('[Battalion] load error:', e.message);
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function confirmClaim() {
    const c = claiming;
    if (!c) return;
    setBusy(true);
    try {
      const awarded = await claimChallenge(cadet.id, c.id, c.bonusPoints || 0);
      if (awarded) {
        refreshCadet();
        toast.show(`+${c.bonusPoints || 0} pts added to your Lancer Score`);
      } else {
        toast.show('You already claimed this bonus', 'info');
      }
    } catch (e) {
      toast.show('Could not claim the bonus. Try again.', 'error');
    } finally {
      setBusy(false);
      setClaiming(null);
    }
  }

  if (!cadet) return null;

  const completed = cadet.completedChallenges || [];
  const group = groupChallenges[0];
  const invites = (cadet.groupInvites || []).length;

  return (
    <Screen
      title="Battalion"
      subtitle={BRAND.name}
      right={<IconButton icon="calendar-outline" label="Open calendar" onPress={() => navigation.navigate('Calendar')} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
    >
      {invites > 0 && (
        <Banner
          icon="mail-unread-outline"
          color={COLORS.secondary}
          text={`${invites} group goal invite${invites > 1 ? 's' : ''} waiting for you`}
          onPress={() => navigation.navigate('GroupChallenge')}
        />
      )}

      {/* Bonus challenges */}
      <SectionHeader title="BONUS CHALLENGES" />
      {challenges.length === 0 ? (
        <Card><EmptyState icon="flash-outline" title="No active challenges" text="Your instructors post bonus challenges here." /></Card>
      ) : challenges.map(c => {
        const done = completed.includes(c.id);
        const pts = c.bonusPoints || 50;
        return (
          <Card key={c.id} accent={COLORS.accent}>
            <View style={styles.chHead}>
              <Ionicons name="flash" size={18} color={COLORS.accent} />
              <Text style={styles.chTitle} numberOfLines={2}>{c.title}</Text>
              <Text style={styles.chPts}>+{pts}</Text>
            </View>
            {!!c.description && <Text style={[TYPE.body, { marginTop: SPACING.xs }]}>{c.description}</Text>}
            {done ? (
              <View style={styles.claimed}>
                <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                <Text style={styles.claimedText}>Bonus claimed</Text>
              </View>
            ) : (
              <Button title={`Claim +${pts} pts`} variant="primary" color={COLORS.primary} onPress={() => setClaiming({ ...c, bonusPoints: pts })}
                style={{ marginTop: SPACING.md }} />
            )}
          </Card>
        );
      })}

      {/* Group goal */}
      <SectionHeader title="GROUP GOALS" action="See all" onAction={() => navigation.navigate('GroupChallenge')} />
      {group ? (
        <Card onPress={() => navigation.navigate('GroupChallenge')} accent={COLORS.secondary} label="Open group goals">
          <Text style={styles.groupTitle}>{group.title}</Text>
          {!!group.description && <Text style={[TYPE.caption, { marginTop: 2 }]} numberOfLines={2}>{group.description}</Text>}
          {(() => {
            const cur = group.current || 0;
            const tgt = group.target || 1;
            const pct = Math.min(1, cur / tgt);
            const color = pct >= 1 ? COLORS.success : COLORS.secondary;
            return (
              <>
                <View style={styles.groupNums}>
                  <Text style={TYPE.caption}>{cur.toLocaleString()} / {tgt.toLocaleString()}</Text>
                  <Text style={[styles.groupPct, { color }]}>{Math.round(pct * 100)}%</Text>
                </View>
                <ProgressBar value={pct} color={color} />
              </>
            );
          })()}
        </Card>
      ) : (
        <Card><EmptyState icon="people-outline" title="No group goals yet" text="Team up with other cadets on a shared target." /></Card>
      )}

      {/* Events */}
      <SectionHeader title="UPCOMING EVENTS" action="Calendar" onAction={() => navigation.navigate('Calendar')} />
      {events.length === 0 ? (
        <Card><EmptyState icon="calendar-outline" title="Nothing scheduled" text="Upcoming battalion events show up here." /></Card>
      ) : (
        <Card padded={false}>
          {events.map((ev, i) => {
            const color = CATEGORY_COLORS[ev.category] || COLORS.primary;
            const [, mm, dd] = (ev.date || '').split('-');
            return (
              <View key={ev.id || i} style={[styles.evRow, i > 0 && styles.evDivider]}>
                <View style={[styles.evDate, { borderColor: color }]}>
                  <Text style={[styles.evMonth, { color }]}>{mm ? MONTHS[parseInt(mm, 10) - 1] : ''}</Text>
                  <Text style={styles.evDay}>{dd ? parseInt(dd, 10) : ''}</Text>
                </View>
                <Text style={styles.evTitle} numberOfLines={2}>{ev.title}</Text>
              </View>
            );
          })}
        </Card>
      )}

      {/* Battalion totals */}
      {stats && (stats.totalSessions || 0) > 0 ? (
        <>
          <SectionHeader title="BATTALION TOTALS" />
          <Card>
            <View style={{ flexDirection: 'row' }}>
              <StatTile value={(stats.totalSessions || 0).toLocaleString()} label="Sessions" />
              <StatTile value={Math.round((stats.totalPTMinutes || 0) / 60).toLocaleString()} label="Hours of PT" color={COLORS.primary} />
            </View>
          </Card>
        </>
      ) : null}

      <Sheet visible={!!claiming} onClose={() => !busy && setClaiming(null)} title="Claim bonus?">
        <Text style={TYPE.body}>
          Did you complete "{claiming?.title}"? Only claim it if you really did. You'll get +{claiming?.bonusPoints} pts.
        </Text>
        <Button title={`Claim +${claiming?.bonusPoints || 0} pts`} onPress={confirmClaim} loading={busy}
          color={COLORS.accent} style={{ marginTop: SPACING.lg }} />
        <Button title="Cancel" variant="ghost" color={COLORS.textMuted} onPress={() => setClaiming(null)}
          disabled={busy} style={{ marginTop: SPACING.sm }} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  chTitle: { flex: 1, fontFamily: FONTS.subheading, fontSize: SIZES.lg, color: COLORS.text },
  chPts: { fontFamily: FONTS.display, fontSize: SIZES.xl, color: COLORS.accent },
  claimed: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.md },
  claimedText: { fontFamily: FONTS.body, fontSize: SIZES.sm, color: COLORS.success, fontWeight: '600' },
  groupTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.lg, color: COLORS.text },
  groupNums: { flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACING.md, marginBottom: 6 },
  groupPct: { fontFamily: FONTS.display, fontSize: SIZES.md },
  evRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.md },
  evDivider: { borderTopWidth: 1, borderTopColor: COLORS.border },
  evDate: { width: 48, alignItems: 'center', borderLeftWidth: 3, paddingLeft: 4 },
  evMonth: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, letterSpacing: 1 },
  evDay: { fontFamily: FONTS.display, fontSize: SIZES.xl, color: COLORS.text, lineHeight: 26 },
  evTitle: { flex: 1, fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text },
});
