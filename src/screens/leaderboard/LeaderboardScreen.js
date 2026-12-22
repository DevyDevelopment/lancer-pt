// Ranks — every leaderboard behind one control, with one filter sheet.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, TYPE } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { listenLeaderboard, getAllCadets, getCCLeaderboard } from '../../firebase/firestoreService';
import TierBadge from '../../components/TierBadge';
import { fitnessRating } from '../../constants/tiers';
import { Header, Segmented, Chip, Sheet, Button, EmptyState, IconButton } from '../../components/ui';

const BOARDS = [
  { key: 'overall', label: 'Fitness Rating' },
  { key: 'pushups', label: 'Push-ups' },
  { key: 'plank', label: 'Plank' },
  { key: 'mile', label: 'Mile' },
  { key: 'company', label: 'Company' },
  { key: 'cc', label: 'Cadet Challenge' },
];
const TIME_FILTERS = [
  { key: 'all_time', label: 'All time' },
  { key: 'this_week', label: 'Trained this week' },
  { key: 'today', label: 'Trained today' },
];
const GENDERS = [
  { key: 'all', label: 'Everyone' },
  { key: 'Male', label: 'Male' },
  { key: 'Female', label: 'Female' },
];

const podium = rank => (rank === 1 ? COLORS.gold : rank === 2 ? COLORS.silver : rank === 3 ? COLORS.bronze : null);

export default function LeaderboardScreen({ navigation, route, initialBoard, onBack }) {
  const insets = useSafeAreaInsets();
  const { cadet } = useAuth();
  const [board, setBoard] = useState(initialBoard || route?.params?.board || 'overall');
  const [time, setTime] = useState('all_time');
  const [gender, setGender] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [entries, setEntries] = useState([]);
  const [ccEntries, setCcEntries] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    if (board === 'company') {
      getAllCadets()
        .then(cadets => {
          if (!mounted) return;
          const groups = {};
          cadets.filter(c => !c.injured && c.company && c.company !== 'None').forEach(c => {
            (groups[c.company] = groups[c.company] || []).push(c);
          });
          setCompanies(Object.entries(groups).map(([name, members]) => ({
            name,
            count: members.length,
            avg: Math.round(members.reduce((s, c) => s + fitnessRating(c), 0) / (members.length || 1)),
            top: [...members].sort((a, b) => fitnessRating(b) - fitnessRating(a)).slice(0, 5),
          })).sort((a, b) => b.avg - a.avg));
          setLoading(false);
        })
        .catch(err => { console.warn('[Ranks] company fetch failed:', err.message); mounted && setLoading(false); });
      return () => { mounted = false; };
    }
    if (board === 'cc') {
      getCCLeaderboard()
        .then(data => { if (mounted) { setCcEntries(data); setLoading(false); } })
        .catch(err => { console.warn('[Ranks] CC fetch failed:', err.message); mounted && setLoading(false); });
      return () => { mounted = false; };
    }
    const unsub = listenLeaderboard(board, data => { setEntries(data); setLoading(false); }, time, gender);
    return () => { mounted = false; unsub?.(); };
  }, [board, time, gender]);

  const rows = useMemo(() => {
    if (board === 'cc') return gender === 'all' ? ccEntries : ccEntries.filter(e => e.gender === gender);
    return entries;
  }, [board, entries, ccEntries, gender]);

  const myIndex = board === 'company' ? -1 : rows.findIndex(r => r.id === cadet?.id);
  const usesTime = board !== 'company' && board !== 'cc';
  const usesGender = board !== 'company';
  const filterSummary = [
    usesTime ? TIME_FILTERS.find(f => f.key === time)?.label : null,
    usesGender ? GENDERS.find(g => g.key === gender)?.label : null,
  ].filter(Boolean).join(' · ');
  const filtersActive = (usesTime && time !== 'all_time') || (usesGender && gender !== 'all');

  const header = (
    <View>
      <Header title="Ranks" onBack={onBack} right={usesGender ? (
        <IconButton icon={filtersActive ? 'options' : 'options-outline'} label="Filters"
          color={filtersActive ? COLORS.primary : COLORS.textMuted} onPress={() => setFiltersOpen(true)} />
      ) : null} />
      <Segmented options={BOARDS} value={board} onChange={setBoard} scrollable style={{ paddingHorizontal: SPACING.base }} />
      <View style={styles.subRow}>
        <Text style={TYPE.caption}>
          {board === 'cc' ? 'Average Cadet Challenge percentile' : board === 'company' ? 'Average Fitness Rating per cadet'
            : board === 'overall' ? `Best push-up + plank + mile · ${filterSummary}` : `Best score · ${filterSummary}`}
        </Text>
        {board !== 'company' && board !== 'cc' ? <Text style={TYPE.caption}>Injured cadets hidden</Text> : null}
      </View>
      {myIndex >= 0 ? (
        <View style={styles.youRow}>
          <Ionicons name="person-circle" size={18} color={COLORS.primary} />
          <Text style={styles.youText}>You're #{myIndex + 1} of {rows.length}</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {loading ? (
        <>
          {header}
          <View style={styles.center}><ActivityIndicator color={COLORS.primary} size="large" /></View>
        </>
      ) : board === 'company' ? (
        <FlatList
          data={companies}
          keyExtractor={c => c.name}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingBottom: SPACING.xxxl }}
          ListEmptyComponent={<EmptyState icon="business-outline" title="No company data yet" />}
          renderItem={({ item, index }) => (
            <View style={[styles.company, index === 0 && { borderColor: COLORS.gold + '88' }]}>
              <View style={styles.companyHead}>
                <Text style={[styles.rank, { color: podium(index + 1) || COLORS.textDim }]}>#{index + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={TYPE.caption}>{item.count} cadets</Text>
                </View>
                <Text style={[styles.score, { color: index === 0 ? COLORS.gold : COLORS.text }]}>{item.avg.toLocaleString()}</Text>
              </View>
              {item.top.map((m, mi) => (
                <TouchableOpacity key={m.id} style={styles.member}
                  onPress={() => navigation.navigate('CadetProfile', { cadetId: m.id, nickname: m.nickname })}>
                  <Text style={styles.memberRank}>{mi + 1}</Text>
                  <Text style={styles.memberName} numberOfLines={1}>{m.nickname}</Text>
                  <Text style={styles.memberScore}>{fitnessRating(m)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={item => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingBottom: SPACING.xxxl }}
          ListEmptyComponent={
            board === 'cc'
              ? <EmptyState icon="clipboard-outline" title="No Cadet Challenge scores yet" text="Instructors enter these after each test." />
              : <EmptyState icon="trophy-outline" title="No entries yet" text="Finish a session to get on the board." />
          }
          renderItem={({ item, index }) => {
            const rank = index + 1;
            const pc = podium(rank);
            const isMe = item.id === cadet?.id;
            const value = board === 'cc' ? item.avgPercentile : item.score;
            return (
              <TouchableOpacity
                style={[styles.row, isMe && styles.rowMe]}
                activeOpacity={0.75}
                onPress={() => navigation.navigate('CadetProfile', { cadetId: item.id, nickname: item.nickname })}
                accessibilityRole="button"
                accessibilityLabel={`Rank ${rank}, ${item.nickname}, ${value}${board === 'cc' ? ' percentile' : board === 'overall' ? ' rating' : ' points'}`}
              >
                <Text style={[styles.rank, { color: pc || COLORS.textDim }]}>{rank}</Text>
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name} numberOfLines={1}>{item.nickname || '—'}{isMe ? ' (you)' : ''}</Text>
                    <TierBadge tier={item.tier || 1} gender={item.gender} />
                  </View>
                  <Text style={TYPE.caption} numberOfLines={1}>
                    {[item.jrotcRank, board === 'cc' ? item.company : null, board === 'cc' && item.season ? `${item.season} ${item.year}` : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.score, { color: pc || COLORS.text }]}>{board === 'cc' ? (value ?? 0) : (value || 0).toLocaleString()}</Text>
                  <Text style={styles.scoreUnit}>{board === 'cc' ? 'percentile' : board === 'overall' ? 'rating' : 'pts'}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      <Sheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters">
        {usesTime ? (
          <>
            <Text style={[TYPE.overline, { marginBottom: SPACING.sm }]}>TIME</Text>
            <View style={styles.chips}>
              {TIME_FILTERS.map(f => <Chip key={f.key} label={f.label} selected={time === f.key} onPress={() => setTime(f.key)} />)}
            </View>
          </>
        ) : null}
        <Text style={[TYPE.overline, { marginVertical: SPACING.sm }]}>CADETS</Text>
        <View style={styles.chips}>
          {GENDERS.map(g => <Chip key={g.key} label={g.label} selected={gender === g.key} onPress={() => setGender(g.key)} />)}
        </View>
        <Button title="Done" onPress={() => setFiltersOpen(false)} style={{ marginTop: SPACING.xl }} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  subRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: SPACING.base, marginTop: SPACING.md, marginBottom: SPACING.sm },
  youRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: SPACING.base, marginBottom: SPACING.sm,
    padding: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: COLORS.primary + '1A',
  },
  youText: { fontFamily: FONTS.body, fontSize: SIZES.sm, color: COLORS.text, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginHorizontal: SPACING.base,
    paddingVertical: SPACING.md, paddingHorizontal: SPACING.xs, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border,
  },
  rowMe: { backgroundColor: COLORS.surfaceAlt, borderRadius: RADIUS.md, borderBottomWidth: 0, paddingHorizontal: SPACING.md, marginHorizontal: SPACING.sm },
  rank: { fontFamily: FONTS.display, fontSize: SIZES.xl, width: 36, textAlign: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: 2 },
  name: { fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text, fontWeight: '600', flexShrink: 1 },
  score: { fontFamily: FONTS.display, fontSize: SIZES.xl },
  scoreUnit: { ...TYPE.caption, fontSize: 11 },
  company: {
    marginHorizontal: SPACING.base, marginBottom: SPACING.md, backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden',
  },
  companyHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.md },
  member: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md, minHeight: 44,
    paddingHorizontal: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  memberRank: { ...TYPE.caption, width: 36, textAlign: 'center' },
  memberName: { flex: 1, fontFamily: FONTS.body, fontSize: SIZES.sm, color: COLORS.textMuted },
  memberScore: { fontFamily: FONTS.display, fontSize: SIZES.md, color: COLORS.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
});
