// Public profile of another cadet, with a side-by-side comparison against you.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, EVENT_META, TYPE } from '../../constants/theme';
import { getCadet } from '../../firebase/firestoreService';
import { useAuth } from '../../hooks/useAuth';
import TierBadge from '../../components/TierBadge';
import TierProgress from '../../components/TierProgress';
import { TIER_COLORS, fitnessRating } from '../../constants/tiers';
import { BADGES } from '../../constants/badges';
import BadgeIcon from '../../components/BadgeIcon';
import { formatPlankTime } from '../../data/plankScores';
import { formatMileTime } from '../../data/mileScores';
import { Screen, Card, SectionHeader, StatTile, EmptyState } from '../../components/ui';

export default function CadetProfileScreen({ navigation, route }) {
  const { cadetId, nickname } = route.params || {};
  const { cadet: me } = useAuth();
  const [cadet, setCadet] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!cadetId) { setLoading(false); return; }
    getCadet(cadetId)
      .then(data => setCadet(data))
      .catch(() => setCadet(null))
      .finally(() => setLoading(false));
  }, [cadetId]);

  const back = () => navigation.goBack();

  if (loading) {
    return (
      <Screen title={nickname || 'Cadet'} onBack={back} scroll={false}>
        <View style={styles.center}><ActivityIndicator color={COLORS.primary} size="large" /></View>
      </Screen>
    );
  }
  if (!cadet) {
    return (
      <Screen title={nickname || 'Cadet'} onBack={back} scroll={false}>
        <EmptyState icon="person-outline" title="Cadet not found" text="They may have left the battalion." action="Go back" onAction={back} />
      </Screen>
    );
  }

  const tierNum = cadet.tier || 1;
  const tierColor = TIER_COLORS[tierNum];
  const badges = (cadet.badges || []).map(id => BADGES[id]).filter(Boolean).filter(b => !b.adminOnly);
  const isMe = me?.id === cadet.id;
  const events = [
    { meta: EVENT_META.pushup, theirs: cadet.bestPushupScore || 0, mine: me?.bestPushupScore || 0,
      pb: cadet.bestPushupReps ? `${cadet.bestPushupReps} reps` : '—' },
    { meta: EVENT_META.plank, theirs: cadet.bestPlankScore || 0, mine: me?.bestPlankScore || 0,
      pb: cadet.bestPlankDisplay || (cadet.bestPlankSeconds ? formatPlankTime(cadet.bestPlankSeconds) : '—') },
    { meta: EVENT_META.mile, theirs: cadet.bestMileScore || 0, mine: me?.bestMileScore || 0,
      pb: cadet.bestMileDisplay || (cadet.bestMileSeconds ? formatMileTime(cadet.bestMileSeconds) : '—') },
  ];

  return (
    <Screen title={cadet.nickname || nickname} subtitle={[cadet.jrotcRank, cadet.company !== 'None' ? cadet.company : null].filter(Boolean).join(' · ')} onBack={back}>
      <Card accent={tierColor}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={TYPE.overline}>FITNESS RATING</Text>
            <Text style={[styles.total, { color: tierColor }]}>{fitnessRating(cadet)}</Text>
            <Text style={TYPE.caption}>{(cadet.lancerScore || 0).toLocaleString()} Lancer pts</Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: SPACING.sm }}>
            <TierBadge tier={tierNum} gender={cadet.gender} size="lg" />
            {(cadet.streak || 0) > 0 ? (
              <View style={styles.streak}>
                <Ionicons name="flame" size={16} color={COLORS.streak} />
                <Text style={styles.streakText}>{cadet.streak}-day streak</Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={{ marginTop: SPACING.base }}>
          <TierProgress cadet={cadet} compact />
        </View>
        {(cadet.specialTeams || []).length > 0 || cadet.injured ? (
          <View style={styles.tags}>
            {cadet.injured ? <Text style={[styles.tag, { color: COLORS.danger, borderColor: COLORS.danger + '66' }]}>Injured</Text> : null}
            {(cadet.specialTeams || []).map(t => <Text key={t} style={styles.tag}>{t}</Text>)}
          </View>
        ) : null}
      </Card>

      <SectionHeader title={isMe ? 'BEST EVENTS' : 'BEST EVENTS · THEM VS YOU'} />
      {events.map(({ meta, theirs, mine, pb }) => {
        const diff = theirs - mine;
        return (
          <Card key={meta.key}>
            <View style={styles.evRow}>
              <Ionicons name={meta.icon} size={20} color={meta.color} />
              <View style={{ flex: 1 }}>
                <Text style={styles.evLabel}>{meta.label}</Text>
                <Text style={TYPE.caption}>PB {pb}</Text>
              </View>
              <Text style={[styles.evScore, { color: meta.color }]}>{theirs}</Text>
              {!isMe ? (
                <View style={styles.vs}>
                  <Text style={TYPE.caption}>You {mine}</Text>
                  <Text style={[styles.diff, { color: diff > 0 ? COLORS.danger : diff < 0 ? COLORS.success : COLORS.textDim }]}>
                    {diff === 0 ? 'tied' : diff > 0 ? `${diff} ahead` : `${-diff} behind`}
                  </Text>
                </View>
              ) : null}
            </View>
          </Card>
        );
      })}

      <Card>
        <View style={{ flexDirection: 'row' }}>
          <StatTile value={cadet.totalSessions || 0} label="Sessions" small />
          <StatTile value={`+${cadet.challengeBonus || 0}`} label="Bonus pts" color={COLORS.accent} small />
          <StatTile value={Object.keys(cadet.ribbons || {}).length} label="Ribbons" color={COLORS.primary} small />
        </View>
      </Card>

      {badges.length > 0 ? (
        <>
          <SectionHeader title={`BADGES · ${badges.length}`} />
          <View style={styles.badgeGrid}>
            {badges.map(b => (
              <View key={b.id} style={styles.badge} accessible accessibilityLabel={b.name}>
                <BadgeIcon badge={b} size={40} />
                <Text style={styles.badgeName} numberOfLines={2}>{b.name}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  total: { fontFamily: FONTS.display, fontSize: SIZES.huge, lineHeight: 56 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  streakText: { fontFamily: FONTS.body, fontSize: SIZES.xs, color: COLORS.streak, fontWeight: '700' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: SPACING.md },
  tag: {
    fontFamily: FONTS.body, fontSize: SIZES.xs, color: COLORS.textMuted, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.round, paddingHorizontal: SPACING.sm, paddingVertical: 3, overflow: 'hidden',
  },
  evRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  evLabel: { fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text, fontWeight: '600' },
  evScore: { fontFamily: FONTS.display, fontSize: SIZES.xxl },
  vs: { alignItems: 'flex-end', minWidth: 76 },
  diff: { fontFamily: FONTS.body, fontSize: SIZES.xs, fontWeight: '700' },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  badge: {
    width: '31.5%', minHeight: 88, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1,
    borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', padding: SPACING.sm, gap: 4,
  },
  badgeName: { fontFamily: FONTS.body, fontSize: SIZES.xs, color: COLORS.text, textAlign: 'center', fontWeight: '600' },
});
