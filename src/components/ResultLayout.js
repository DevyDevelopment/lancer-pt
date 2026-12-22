// Shared results template for the three PT events.
import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, TYPE } from '../constants/theme';
import { BADGES } from '../constants/badges';
import BadgeIcon from './BadgeIcon';
import { Card, Button, Banner, StatTile, Sheet } from './ui';
import { gradeFor } from '../screens/tools/ScoreCalculatorScreen';

export default function ResultLayout({
  meta, reason, value, valueLabel, score, prevBest, isNewPB, dnf, note,
  saving, saved, savedOffline, capped, earnedBadges = [], onSubmit, onDone, children,
}) {
  const insets = useSafeAreaInsets();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const grade = gradeFor(score);
  const diff = score - (prevBest || 0);

  function done() {
    if (!saved) { setConfirmLeave(true); return; }
    onDone();
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {reason ? <Text style={styles.reason}>{reason}</Text> : null}

        <View style={[styles.hero, { borderColor: meta.color + '55' }]}>
          <View style={styles.heroTop}>
            <Ionicons name={meta.icon} size={18} color={meta.color} />
            <Text style={[TYPE.overline, { color: meta.color }]}>{meta.label.toUpperCase()}</Text>
          </View>
          <Text style={[styles.value, dnf && { color: COLORS.danger }]} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
          <Text style={TYPE.caption}>{valueLabel}</Text>
          <View style={styles.scorePill}>
            <Text style={[styles.score, { color: score >= 100 ? COLORS.gold : COLORS.text }]}>{score}</Text>
            <Text style={styles.pts}>pts</Text>
            {!dnf ? <Text style={[styles.grade, { color: grade.color }]}>{grade.label}</Text> : null}
          </View>
          {isNewPB && !dnf ? (
            <View style={styles.pb}>
              <Ionicons name="trophy" size={16} color={COLORS.gold} />
              <Text style={styles.pbText}>New personal best</Text>
            </View>
          ) : null}
          {note ? <Text style={[TYPE.caption, { marginTop: SPACING.sm, color: COLORS.warning }]}>{note}</Text> : null}
        </View>

        <Card>
          <View style={{ flexDirection: 'row' }}>
            <StatTile value={prevBest ? prevBest : '—'} label="Previous best" small />
            <StatTile
              value={prevBest ? `${diff >= 0 ? '+' : ''}${diff}` : '—'}
              label="Change"
              color={!prevBest ? COLORS.text : diff >= 0 ? COLORS.success : COLORS.danger}
              small
            />
          </View>
        </Card>

        {children}

        {saved ? (
          <Banner
            icon={savedOffline ? 'cloud-offline-outline' : 'checkmark-circle'}
            color={savedOffline ? COLORS.warning : COLORS.success}
            text={savedOffline ? "Saved on this phone. It'll sync when you're back online." : 'Score submitted'}
          />
        ) : null}

        {saved && capped ? (
          <Banner
            icon="hourglass-outline"
            color={COLORS.warning}
            text="Saved, but you've hit today's limit of 8 scored sessions for this event, so it didn't add Lancer Score points."
          />
        ) : null}

        {saved && earnedBadges.length > 0 ? (
          <Card accent={COLORS.gold}>
            <Text style={TYPE.overline}>BADGES EARNED</Text>
            {earnedBadges.map(id => {
              const b = BADGES[id];
              return b ? (
                <View key={id} style={styles.badgeRow}>
                  <BadgeIcon badge={b} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.badgeName}>{b.name}</Text>
                    <Text style={TYPE.caption}>{b.desc}</Text>
                  </View>
                </View>
              ) : null;
            })}
          </Card>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: SPACING.base + insets.bottom }]}>
        {!saved ? (
          <Button title="Submit score" icon="cloud-upload-outline" size="lg" color={meta.color} onPress={onSubmit} loading={saving} />
        ) : null}
        <Button title={saved ? 'Done' : 'Discard'} variant={saved ? 'secondary' : 'ghost'} color={COLORS.textMuted}
          onPress={done} disabled={saving} style={{ marginTop: saved ? 0 : SPACING.sm }} />
      </View>

      <Sheet visible={confirmLeave} onClose={() => setConfirmLeave(false)} title="Discard this session?">
        <Text style={TYPE.body}>Your score hasn't been submitted. If you leave now it won't count toward your Lancer Score.</Text>
        <Button title="Submit score" color={meta.color} style={{ marginTop: SPACING.lg }}
          onPress={() => { setConfirmLeave(false); onSubmit(); }} />
        <Button title="Discard" variant="danger" style={{ marginTop: SPACING.sm }}
          onPress={() => { setConfirmLeave(false); onDone(); }} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.base, paddingBottom: SPACING.xl },
  reason: { ...TYPE.caption, textAlign: 'center', marginBottom: SPACING.md },
  hero: {
    alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, borderWidth: 1,
    paddingVertical: SPACING.xl, paddingHorizontal: SPACING.base, marginBottom: SPACING.md,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: SPACING.sm },
  value: { fontFamily: FONTS.display, fontSize: SIZES.giant, color: COLORS.text, lineHeight: 84 },
  scorePill: {
    flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: SPACING.base,
    backgroundColor: COLORS.surfaceAlt, borderRadius: RADIUS.round, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm,
  },
  score: { fontFamily: FONTS.display, fontSize: SIZES.xxl },
  pts: { ...TYPE.caption },
  grade: { fontFamily: FONTS.body, fontSize: SIZES.sm, fontWeight: '700', marginLeft: SPACING.sm },
  pb: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.md },
  pbText: { fontFamily: FONTS.subheading, fontSize: SIZES.md, color: COLORS.gold },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginTop: SPACING.md },
  badgeIcon: { fontSize: 28 },
  badgeName: { fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text, fontWeight: '600' },
  footer: { paddingHorizontal: SPACING.base, paddingTop: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.border },
});
