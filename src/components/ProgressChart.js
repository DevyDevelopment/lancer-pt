import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions, ActivityIndicator } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../constants/theme';
import { getSessionsByType } from '../firebase/firestoreService';
import { TIER_COLORS } from '../constants/tiers';

const { width: SCREEN_W } = Dimensions.get('window');
const CHART_W = SCREEN_W - SPACING.base * 2;

const EVENT_TABS = [
  { key: 'pushup', label: 'PUSH-UPS', color: '#F97316' },
  { key: 'plank',  label: 'PLANK',    color: '#8B5CF6' },
  { key: 'mile',   label: 'MILE',     color: COLORS.success },
];

export default function ProgressChart({ uid, tierColor }) {
  const [activeTab, setActiveTab] = useState('pushup');
  const [chartData, setChartData] = useState({});
  const [loading, setLoading] = useState(false);

  // Clear cache when uid changes (e.g. viewing a different cadet's profile)
  useEffect(() => {
    setChartData({});
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    loadEvent(activeTab);
  }, [uid, activeTab]);

  async function loadEvent(type) {
    // Only skip if already successfully loaded (not if error — allow retry)
    if (chartData[type]?.length > 0) return;
    setLoading(true);
    try {
      const sessions = await getSessionsByType(uid, type, 30);
      setChartData(prev => ({ ...prev, [type]: sessions }));
    } catch (e) {
      console.warn('[ProgressChart] load failed:', e.message);
      // Don't cache the error — next tab switch will retry
    } finally {
      setLoading(false);
    }
  }

  const tab = EVENT_TABS.find(t => t.key === activeTab) || EVENT_TABS[0];
  const sessions = chartData[activeTab] || [];
  const scores = sessions.map(s => s.score || 0).filter(n => n > 0);

  // Build labels — show every Nth session to avoid crowding
  const step = Math.max(1, Math.floor(scores.length / 6));
  const labels = scores.map((_, i) => (i % step === 0 ? String(i + 1) : ''));

  const hasData = scores.length >= 2;
  const trend = hasData ? scores[scores.length - 1] - scores[0] : 0;
  const best  = hasData ? Math.max(...scores) : 0;
  const last  = hasData ? scores[scores.length - 1] : 0;

  return (
    <View style={styles.card}>
      <Text style={[styles.title, { color: tierColor || COLORS.primary }]}>PROGRESS</Text>

      {/* Event tabs */}
      <View style={styles.tabs}>
        {EVENT_TABS.map(t => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, activeTab === t.key && { borderBottomColor: t.color, borderBottomWidth: 2 }]}
            onPress={() => setActiveTab(t.key)}
          >
            <Text style={[styles.tabText, activeTab === t.key && { color: t.color }]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.placeholder}>
          <ActivityIndicator color={tab.color} />
        </View>
      ) : !hasData ? (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderIcon}></Text>
          <Text style={styles.placeholderText}>Complete 2+ sessions to see your progress</Text>
        </View>
      ) : (
        <>
          {/* Stats row */}
          <View style={styles.statsRow}>
            <MiniStat label="LAST"  value={String(last)}  color={tab.color} />
            <MiniStat label="BEST"  value={String(best)}  color={COLORS.warning} />
            <MiniStat label="TREND" value={(trend >= 0 ? '+' : '') + trend} color={trend >= 0 ? COLORS.success : COLORS.danger} />
            <MiniStat label="SESSIONS" value={String(scores.length)} color={COLORS.textDim} />
          </View>

          {/* Line chart */}
          <LineChart
            data={{ labels, datasets: [{ data: scores, strokeWidth: 2 }] }}
            width={CHART_W}
            height={160}
            withDots={scores.length <= 15}
            withShadow={false}
            withInnerLines
            withOuterLines={false}
            fromZero={false}
            chartConfig={{
              backgroundColor: 'transparent',
              backgroundGradientFrom: COLORS.surface,
              backgroundGradientTo: COLORS.surface,
              decimalPlaces: 0,
              color: (opacity = 1) => {
                const hex = tab.color.replace('#', '');
                const r = parseInt(hex.substring(0, 2), 16);
                const g = parseInt(hex.substring(2, 4), 16);
                const b = parseInt(hex.substring(4, 6), 16);
                return `rgba(${r},${g},${b},${opacity})`;
              },
              labelColor: () => COLORS.textDim,
              propsForLabels: { fontFamily: FONTS.regular, fontSize: 12 },
              propsForDots: { r: '3', strokeWidth: '1', stroke: tab.color },
            }}
            style={styles.chart}
            bezier
          />
        </>
      )}
    </View>
  );
}

function MiniStat({ label, value, color }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={[styles.miniVal, { color }]}>{value}</Text>
      <Text style={styles.miniLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.base,
    marginBottom: SPACING.base,
  },
  title: {
    fontFamily: FONTS.subheading,
    fontSize: SIZES.xs,
    letterSpacing: 2,
    marginBottom: SPACING.sm,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: SPACING.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontFamily: FONTS.subheading,
    fontSize: SIZES.xs,
    color: COLORS.textDim,
    letterSpacing: 1,
  },
  placeholder: {
    height: 140,
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  placeholderIcon: { fontSize: 32 },
  placeholderText: {
    fontFamily: FONTS.regular,
    fontSize: SIZES.sm,
    color: COLORS.textDim,
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    marginBottom: SPACING.sm,
  },
  miniVal: {
    fontFamily: FONTS.heading,
    fontSize: SIZES.lg,
  },
  miniLabel: {
    fontFamily: FONTS.light,
    fontSize: 12,
    color: COLORS.textDim,
    letterSpacing: 1,
    marginTop: 2,
  },
  chart: {
    borderRadius: RADIUS.sm,
    marginLeft: -SPACING.sm,
  },
});
