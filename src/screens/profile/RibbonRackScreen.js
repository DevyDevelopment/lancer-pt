import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Modal, Dimensions, ActivityIndicator, Alert,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header as UIHeader } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { grantRibbon, revokeRibbon } from '../../firebase/firestoreService';
import { RIBBONS, RIBBON_ORDER, getSortedRibbons, getLampForCount } from '../../data/ribbons';

const SCREEN_W = Dimensions.get('window').width;
const RACK_PADDING = 12;
const PER_ROW = 3;
const GAP = 3;
const RACK_INNER = SCREEN_W - SPACING.base * 2 - RACK_PADDING * 2;
const RW = Math.floor((RACK_INNER - GAP * (PER_ROW - 1)) / PER_ROW);
const RH = Math.round(RW * 0.38);

// Group ribbons by category for builder view
const GROUPS = [
  { label: 'SPECIAL AWARDS', ids: ['heroism', 'superior_cadet'] },
  { label: 'N-1  ACADEMIC / PERSONAL', ids: ['N-1-1','N-1-2','N-1-3','N-1-4','N-1-5','N-1-6','N-1-7','N-1-8','N-1-9','N-1-10'] },
  { label: 'N-2  PHYSICAL FITNESS / ATHLETICS', ids: ['N-2-1','N-2-2','N-2-3','N-2-4','N-2-5'] },
  { label: 'N-3  LEADERSHIP / ACTIVITIES', ids: ['N-3-1','N-3-2','N-3-3','N-3-4','N-3-5','N-3-6','N-3-7','N-3-8','N-3-9','N-3-10','N-3-11','N-3-12','N-3-13','N-3-14','N-3-15'] },
  { label: 'N-4  COMMUNITY SERVICE', ids: ['N-4-1','N-4-2','N-4-3','N-4-4','N-4-5','N-4-6','N-4-7'] },
  { label: 'UNIT AWARDS', ids: ['lancer_bn'] },
];

export default function RibbonRackScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { cadet, refreshCadet } = useAuth();
  const [tab, setTab] = useState('rack'); // 'rack' | 'builder'
  const [selected, setSelected] = useState({});
  const [saving, setSaving] = useState(null); // ribbonId being saved
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    if (cadet) setSelected(cadet.ribbons || {});
  }, [cadet?.id]);

  if (!cadet) return null;

  const earned = getSortedRibbons(selected);

  // Build rows of PER_ROW for the mounting board
  const rows = [];
  for (let i = 0; i < earned.length; i += PER_ROW) {
    const row = earned.slice(i, i + PER_ROW);
    while (row.length < PER_ROW) row.push(null);
    rows.push(row);
  }

  async function toggleRibbon(id) {
    setSaving(id);
    const has = (selected[id] || 0) > 0;
    try {
      if (has) {
        await revokeRibbon(cadet.id, id);
        setSelected(prev => {
          const next = { ...prev };
          if ((next[id] || 0) <= 1) delete next[id];
          else next[id] -= 1;
          return next;
        });
      } else {
        await grantRibbon(cadet.id, id);
        setSelected(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
      }
      refreshCadet();
    } catch (e) {
      console.warn('[RibbonRack] toggle failed:', e.message);
      Alert.alert('Error', 'Could not update ribbon. Please try again.');
    }
    setSaving(null);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <UIHeader title="Ribbon rack" subtitle={`${earned.length} selected`} onBack={() => navigation.goBack()} />

      {/* Tab bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'rack' && styles.tabBtnActive]}
          onPress={() => setTab('rack')}
        >
          <Text style={[styles.tabBtnText, tab === 'rack' && styles.tabBtnTextActive]}>MY RACK</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'builder' && styles.tabBtnActive]}
          onPress={() => setTab('builder')}
        >
          <Text style={[styles.tabBtnText, tab === 'builder' && styles.tabBtnTextActive]}>+ SELECT RIBBONS</Text>
        </TouchableOpacity>
      </View>

      {tab === 'rack' ? (
        <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: 60 }}>

          {/* Mounting board */}
          {earned.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No ribbons selected</Text>
              <Text style={styles.emptySub}>Tap "+ SELECT RIBBONS" to add the ribbons you've earned.</Text>
              <TouchableOpacity style={styles.emptyBtn} onPress={() => setTab('builder')}>
                <Text style={styles.emptyBtnText}>+ SELECT RIBBONS</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.sectionTitle}>YOUR RACK</Text>
              <Text style={styles.subNote}>
                Wear ribbons from top-left, highest award first — 3 per row
              </Text>
              <View style={styles.mountingBoard}>
                {rows.map((row, ri) => (
                  <View key={ri} style={styles.rackRow}>
                    {row.map((r, ci) =>
                      r ? (
                        <TouchableOpacity key={r.id} style={styles.slot} onPress={() => setDetail(r)}>
                          <View style={styles.ribbonBar}>
                            {r.colors.map((c, i) => <View key={i} style={[styles.stripe, { backgroundColor: c }]} />)}
                          </View>
                          {getLampForCount(r.count) && (
                            <View style={styles.lamps}>
                              {getLampForCount(r.count).map((lc, i) => (
                                <View key={i} style={[styles.lamp, { backgroundColor: lc }]} />
                              ))}
                            </View>
                          )}
                          <Text style={styles.posNum}>#{ri * PER_ROW + ci + 1}</Text>
                        </TouchableOpacity>
                      ) : (
                        <View key={`e${ci}`} style={styles.emptySlot} />
                      )
                    )}
                  </View>
                ))}
              </View>

              {/* Placement order list */}
              <Text style={[styles.sectionTitle, { marginTop: SPACING.xl }]}>PLACEMENT ORDER</Text>
              <Text style={styles.subNote}>
                Place #1 top-left, fill left to right then down each row
              </Text>
              {earned.map((r, i) => (
                <TouchableOpacity key={r.id} style={styles.orderRow} onPress={() => setDetail(r)}>
                  <Text style={styles.orderNum}>#{i + 1}</Text>
                  <View style={styles.orderStripes}>
                    {r.colors.map((c, ci) => <View key={ci} style={[styles.orderStripe, { backgroundColor: c }]} />)}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.orderNameRow}>
                      {r.code ? <Text style={styles.orderCode}>{r.code}</Text> : null}
                      <Text style={styles.orderName}>{r.shortName}</Text>
                    </View>
                  </View>
                  {r.count > 1 && (
                    <View style={styles.countBadge}>
                      <Text style={styles.countText}>×{r.count}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </>
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: 60 }}>
          <Text style={styles.builderNote}>
            Tap a ribbon to add or remove it from your rack. Your selections are saved automatically.
          </Text>
          {GROUPS.map(group => (
            <View key={group.label} style={{ marginBottom: SPACING.base }}>
              <Text style={styles.groupLabel}>{group.label}</Text>
              {group.ids.map(id => {
                const r = RIBBONS[id];
                if (!r) return null;
                const has = (selected[id] || 0) > 0;
                const isSaving = saving === id;
                return (
                  <TouchableOpacity
                    key={id}
                    style={[styles.builderRow, has && styles.builderRowSelected]}
                    onPress={() => toggleRibbon(id)}
                    disabled={isSaving}
                    onLongPress={() => setDetail(r)}
                  >
                    <View style={[styles.builderStripes, !has && { opacity: 0.35 }]}>
                      {r.colors.map((c, ci) => <View key={ci} style={[styles.builderStripe, { backgroundColor: c }]} />)}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.orderNameRow}>
                        {r.code ? <Text style={[styles.orderCode, has && { color: COLORS.primary }]}>{r.code}</Text> : null}
                        <Text style={[styles.builderName, !has && { color: COLORS.textDim }]}>{r.shortName}</Text>
                      </View>
                      {r.autoGrant && (
                        <Text style={styles.autoTag}>AUTO — based on Cadet Challenge</Text>
                      )}
                    </View>
                    {isSaving ? (
                      <ActivityIndicator size="small" color={COLORS.primary} />
                    ) : (
                      <View style={[styles.checkBox, has && styles.checkBoxSelected]}>
                        {has && <Text style={styles.checkMark}>✓</Text>}
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Detail modal */}
      <Modal visible={!!detail} transparent animationType="fade">
        <TouchableOpacity style={styles.overlay} onPress={() => setDetail(null)} activeOpacity={1}>
          <View style={styles.detailCard}>
            {detail && (
              <>
                <View style={styles.detailRibbon}>
                  {detail.colors.map((c, i) => <View key={i} style={[styles.detailStripe, { backgroundColor: c }]} />)}
                </View>
                {detail.code ? (
                  <Text style={styles.detailCode}>{detail.code}</Text>
                ) : null}
                <Text style={styles.detailName}>{detail.name}</Text>
                <Text style={styles.detailCriteria}>{detail.criteria}</Text>
                {detail.autoGrant && (
                  <View style={styles.autoGrantBadge}>
                    <Text style={styles.autoGrantText}>AUTO-GRANTED BASED ON PT PERFORMANCE</Text>
                  </View>
                )}
                {(selected[detail.id] || 0) > 0 && (
                  <View style={styles.earnedBadge}>
                    <Text style={styles.earnedBadgeText}>SELECTED ×{selected[detail.id]}</Text>
                  </View>
                )}
                <TouchableOpacity style={styles.closeBtn} onPress={() => setDetail(null)}>
                  <Text style={styles.closeBtnText}>CLOSE</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: SPACING.base, paddingTop: 56,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  back: { fontFamily: FONTS.regular, color: COLORS.textMuted, fontSize: SIZES.base },
  title: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.accent, letterSpacing: 3 },
  count: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim },

  tabBar: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: COLORS.border },
  tabBtn: { flex: 1, padding: SPACING.sm, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabBtnActive: { borderBottomColor: COLORS.primary },
  tabBtnText: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2 },
  tabBtnTextActive: { color: COLORS.primary },

  sectionTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 3, marginBottom: 4 },
  subNote: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginBottom: SPACING.base, lineHeight: 16 },

  // Mounting board
  mountingBoard: {
    backgroundColor: '#111', borderRadius: RADIUS.md,
    padding: RACK_PADDING, borderWidth: 2, borderColor: '#333', gap: GAP,
  },
  rackRow: { flexDirection: 'row', gap: GAP },
  slot: { width: RW, alignItems: 'center' },
  ribbonBar: { flexDirection: 'row', width: RW, height: RH, borderRadius: 2, overflow: 'hidden' },
  stripe: { flex: 1 },
  emptySlot: { width: RW, height: RH },
  lamps: { flexDirection: 'row', gap: 2, marginTop: 2, justifyContent: 'center' },
  lamp: { width: 5, height: 5, borderRadius: 3 },
  posNum: { fontFamily: FONTS.light, fontSize: 7, color: '#444', marginTop: 1 },

  // Placement order
  orderRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.sm, marginBottom: 6, gap: SPACING.sm,
  },
  orderNum: { fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.accent, minWidth: 30, textAlign: 'center' },
  orderStripes: { flexDirection: 'row', width: 44, height: 16, borderRadius: 2, overflow: 'hidden' },
  orderStripe: { flex: 1 },
  orderNameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, flexWrap: 'wrap' },
  orderCode: { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.primary, letterSpacing: 1 },
  orderName: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.text },
  countBadge: { backgroundColor: COLORS.accent + '22', borderRadius: RADIUS.round, paddingHorizontal: SPACING.sm, paddingVertical: 2 },
  countText: { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.accent },

  // Builder
  builderNote: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginBottom: SPACING.base, lineHeight: 16 },
  groupLabel: { fontFamily: FONTS.subheading, fontSize: 12, color: COLORS.primary, letterSpacing: 2, marginBottom: SPACING.xs, marginTop: SPACING.sm },
  builderRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: RADIUS.sm,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.sm, marginBottom: 5, gap: SPACING.sm,
  },
  builderRowSelected: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '11' },
  builderStripes: { flexDirection: 'row', width: 40, height: 15, borderRadius: 2, overflow: 'hidden' },
  builderStripe: { flex: 1 },
  builderName: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.text },
  autoTag: { fontFamily: FONTS.light, fontSize: 12, color: COLORS.primary, letterSpacing: 1, marginTop: 1 },
  checkBox: {
    width: 22, height: 22, borderRadius: RADIUS.sm,
    borderWidth: 1.5, borderColor: COLORS.border,
    justifyContent: 'center', alignItems: 'center',
  },
  checkBoxSelected: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  checkMark: { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.onPrimary },

  // Empty state
  emptyBox: { alignItems: 'center', padding: SPACING.xl },
  emptyIcon: { fontSize: 48, marginBottom: SPACING.sm },
  emptyTitle: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text, letterSpacing: 2, marginBottom: SPACING.xs },
  emptySub: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: SPACING.xl },
  emptyBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, paddingHorizontal: SPACING.xl, paddingVertical: SPACING.sm },
  emptyBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.onPrimary, letterSpacing: 2 },

  // Detail modal
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
  detailCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl,
    padding: SPACING.xl, width: '100%',
    borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  detailRibbon: { flexDirection: 'row', width: 140, height: 48, borderRadius: 4, overflow: 'hidden', marginBottom: SPACING.sm },
  detailStripe: { flex: 1 },
  detailCode: { fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.primary, letterSpacing: 3, marginBottom: 2 },
  detailName: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text, letterSpacing: 2, textAlign: 'center', marginBottom: SPACING.sm },
  detailCriteria: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: SPACING.base },
  autoGrantBadge: { backgroundColor: COLORS.primary + '22', borderRadius: RADIUS.round, paddingHorizontal: SPACING.md, paddingVertical: 4, marginBottom: SPACING.sm, borderWidth: 1, borderColor: COLORS.primary },
  autoGrantText: { fontFamily: FONTS.subheading, fontSize: 12, color: COLORS.primary, letterSpacing: 1 },
  earnedBadge: { backgroundColor: COLORS.accent + '22', borderRadius: RADIUS.round, paddingHorizontal: SPACING.md, paddingVertical: 4, marginBottom: SPACING.sm, borderWidth: 1, borderColor: COLORS.accent },
  earnedBadgeText: { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.accent, letterSpacing: 2 },
  closeBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, paddingHorizontal: SPACING.xl, paddingVertical: SPACING.sm, marginTop: SPACING.xs },
  closeBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.onPrimary, letterSpacing: 2 },
});
