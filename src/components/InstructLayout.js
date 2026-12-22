// Shared "before you start" layout for the three PT events.
import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, TYPE } from '../constants/theme';
import { useAuth } from '../hooks/useAuth';
import { Button, Banner } from './ui';

export default function InstructLayout({ meta, summary, steps, tip, warning, startLabel = 'Start session', onStart, children }) {
  const { cadet } = useAuth();
  const insets = useSafeAreaInsets();
  const injured = !!cadet?.injured;
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.summary}>{summary}</Text>

        {children}

        {warning ? <Banner icon="warning-outline" color={COLORS.warning} text={warning} /> : null}

        <Text style={[TYPE.overline, { marginBottom: SPACING.sm }]}>BEFORE YOU START</Text>
        {steps.map((s, i) => (
          <View key={i} style={styles.step}>
            <Text style={styles.stepNum}>{String(i + 1).padStart(2, '0')}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>{s.title}</Text>
              {s.text ? <Text style={styles.stepText}>{s.text}</Text> : null}
            </View>
          </View>
        ))}

        {tip ? (
          <Text style={styles.tipText}><Text style={{ color: COLORS.primary, fontWeight: '700' }}>Tip  </Text>{tip}</Text>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: SPACING.base + insets.bottom }]}>
        {injured ? (
          <Banner
            icon="medkit-outline"
            color={COLORS.danger}
            text="You're marked as injured, so scored sessions are paused. Ask your instructor to clear it when you're ready."
          />
        ) : (
          <Button title={startLabel} icon="play" size="lg" color={meta.color} onPress={onStart} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.base, paddingBottom: SPACING.xl },
  summary: { fontFamily: FONTS.body, fontSize: SIZES.lg, lineHeight: 26, color: COLORS.text, marginBottom: SPACING.xl, marginTop: SPACING.xs },
  step: {
    flexDirection: 'row', gap: SPACING.base, paddingVertical: SPACING.base,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border,
  },
  stepNum: { fontFamily: FONTS.display, fontSize: SIZES.xxl, lineHeight: 30, color: COLORS.primary, width: 36 },
  stepTitle: { fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text, fontWeight: '600' },
  stepText: { ...TYPE.caption, fontSize: SIZES.sm, marginTop: 2, lineHeight: 18 },
  tipText: { ...TYPE.body, fontSize: SIZES.md, lineHeight: 21, marginTop: SPACING.lg },
  footer: { paddingHorizontal: SPACING.base, paddingTop: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.background },
});
