// Me — the cadet's own stats, awards and settings, split into three views.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, Modal, Image, ScrollView } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import ViewShot from 'react-native-view-shot';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, EVENT_META, TYPE } from '../../constants/theme';
import { BRAND } from '../../constants/brand';
import { useAuth } from '../../hooks/useAuth';
import { getSessions, updateCadet, updateGoals, uploadProfilePhoto, syncLeaderboardProfile } from '../../firebase/firestoreService';
import TierBadge from '../../components/TierBadge';
import RankEmblem from '../../components/RankEmblem';
import TierProgress from '../../components/TierProgress';
import ProgressChart from '../../components/ProgressChart';
import { BADGES, BADGE_LEVELS, visibleBadgesFor } from '../../constants/badges';
import BadgeIcon from '../../components/BadgeIcon';
import { AccountRow } from '../../components/AccountAuth';
import { TIER_COLORS, TIERS, tierChecks, fitnessRating } from '../../constants/tiers';
import { getTierTitle } from '../../utils/tierEngine';
import { formatPlankTime } from '../../data/plankScores';
import { formatMileTime } from '../../data/mileScores';
import {
  Screen, Card, Segmented, SectionHeader, StatTile, ProgressBar, ListRow, Button, Chip, EmptyState, Sheet, useToast,
} from '../../components/ui';

const EDITABLE_TEAMS = [
  'Fitness Team', 'Raider Team', 'Armed Drill Team', 'Unarmed Drill Team',
  'Color Guard Team', 'Marksmanship Team', 'Archery Team', 'Drone Team',
  'Sabre Team', 'Academic Team', 'Care Team',
];
const COMPANIES = ['Alpha Company', 'Bravo Company', 'None'];
const BADGE_CATEGORIES = [
  { key: 'starter', label: 'Getting started' },
  { key: 'grind', label: 'Consistency' },
  { key: 'performance', label: 'Performance' },
  { key: 'elite', label: 'Rank & prestige' },
  { key: 'cadet_challenge', label: 'Cadet Challenge' },
  { key: 'battalion', label: 'Battalion & teams' },
];

export default function ProfileScreen({ navigation }) {
  const { cadet, refreshCadet } = useAuth();
  const toast = useToast();
  const [view, setView] = useState('stats');
  const [sessions, setSessions] = useState([]);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState({});
  const [selectedBadge, setSelectedBadge] = useState(null);
  const [editingGoals, setEditingGoals] = useState(false);
  const [goalInputs, setGoalInputs] = useState({});
  const [showRanks, setShowRanks] = useState(false);
  const scoreCardRef = useRef(null);

  useEffect(() => {
    if (!cadet) return;
    getSessions(cadet.id, 30).then(setSessions).catch(() => {});
    resetEdit();
    const g = cadet.goals || {};
    setGoalInputs({
      pushupScore: String(g.pushupScore || ''),
      plankScore: String(g.plankScore || ''),
      mileScore: String(g.mileScore || ''),
    });
  }, [cadet?.id]);

  function resetEdit() {
    setEditData({
      nickname: cadet?.nickname || '',
      jrotcRank: cadet?.jrotcRank || '',
      specialTeams: [...(cadet?.specialTeams || [])],
      company: cadet?.company || 'None',
    });
  }

  async function saveEdit() {
    if (!editData.nickname?.trim()) { toast.show('Nickname can\'t be empty', 'error'); return; }
    try {
      await updateCadet(cadet.id, { ...editData, nickname: editData.nickname.trim() });
      syncLeaderboardProfile(cadet.id).catch(() => {});
      refreshCadet();
      setEditing(false);
      toast.show('Profile saved');
    } catch (e) {
      toast.show('Could not save changes', 'error');
    }
  }

  async function pickProfilePhoto() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { toast.show('Allow photo access in Settings to set a photo', 'error'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.25, // kept small: photos live in Firestore
    });
    if (result.canceled) return;
    try {
      await uploadProfilePhoto(cadet.id, result.assets[0].uri);
      refreshCadet();
      toast.show('Photo updated');
    } catch (e) {
      toast.show(e?.code === 'photo-too-big' ? 'That photo is too big. Crop it closer and try again.' : 'Could not upload photo. Try again.', 'error');
    }
  }

  async function shareScoreCard() {
    try {
      const uri = await scoreCardRef.current.capture();
      if (!(await Sharing.isAvailableAsync())) { toast.show('Sharing isn\'t available on this device', 'error'); return; }
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share score card' });
    } catch (e) {
      toast.show('Could not capture score card', 'error');
    }
  }

  async function saveGoals() {
    try {
      const goals = {};
      ['pushupScore', 'plankScore', 'mileScore'].forEach(k => {
        if (goalInputs[k]) goals[k] = parseInt(goalInputs[k], 10) || 0;
      });
      await updateGoals(cadet.id, goals);
      refreshCadet();
      setEditingGoals(false);
      toast.show('Goals saved');
    } catch (e) {
      toast.show('Could not save goals', 'error');
    }
  }

  if (!cadet) return null;

  const tierNum = cadet.tier || 1;
  const tierColor = TIER_COLORS[tierNum];
  const earned = new Set(cadet.badges || []);
  const ribbonCount = Object.keys(cadet.ribbons || {}).length;
  const visibleBadges = visibleBadgesFor(cadet);

  return (
    <Screen>
      {/* Identity */}
      <View style={styles.idRow}>
        <TouchableOpacity onPress={pickProfilePhoto} accessibilityRole="button" accessibilityLabel="Change profile photo">
          {cadet.profilePhotoUrl ? (
            <Image source={{ uri: cadet.profilePhotoUrl }} style={[styles.photo, { borderColor: tierColor }]} />
          ) : (
            <View style={[styles.photo, styles.photoEmpty, { borderColor: tierColor }]}>
              <Text style={[styles.photoInitial, { color: tierColor }]}>{(cadet.fullName || '?')[0].toUpperCase()}</Text>
            </View>
          )}
          <View style={styles.photoEdit}><Ionicons name="camera" size={12} color={COLORS.text} /></View>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.nickname} numberOfLines={1}>{cadet.nickname || cadet.fullName}</Text>
          <Text style={TYPE.caption} numberOfLines={1}>
            {[cadet.fullName, cadet.jrotcRank, cadet.company !== 'None' ? cadet.company : null].filter(Boolean).join(' · ')}
          </Text>
          <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm, alignItems: 'center' }}>
            <TierBadge tier={tierNum} gender={cadet.gender} />
            {cadet.injured ? <Text style={styles.injured}>Injured</Text> : null}
          </View>
        </View>
      </View>

      <Segmented
        options={[{ key: 'stats', label: 'Stats' }, { key: 'awards', label: 'Badges' }, { key: 'settings', label: 'Settings' }]}
        value={view}
        onChange={setView}
        color={tierColor}
        style={{ marginBottom: SPACING.base }}
      />

      {view === 'stats' && (
        <>
          <Card onPress={() => setShowRanks(true)} label="View all ranks">
            <TierProgress cadet={cadet} onPress={() => setShowRanks(true)} />
          </Card>

          <Card onPress={() => setView('awards')} label="View all badges">
            <View style={styles.badgePeekHead}>
              <Text style={TYPE.overline}>BADGES · {visibleBadges.filter(b => earned.has(b.id)).length} OF {visibleBadges.length}</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.textFaint} />
            </View>
            <View style={styles.badgePeek}>
              {(() => {
                const got = visibleBadges.filter(b => earned.has(b.id));
                const show = got.length ? got.slice(-6).reverse() : visibleBadges.slice(0, 6);
                return show.map(b => <BadgeIcon key={b.id} badge={b} size={40} locked={!earned.has(b.id)} />);
              })()}
            </View>
          </Card>

          <SectionHeader title="SCORE CARD" action="Share" onAction={shareScoreCard} />
          <ViewShot ref={scoreCardRef} options={{ format: 'png', quality: 1 }}>
            <View style={[styles.shareCard, { borderColor: tierColor + '88' }]}>
              <View style={styles.shareHead}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.shareName, { color: tierColor }]} numberOfLines={1}>{cadet.fullName}</Text>
                  <Text style={TYPE.caption}>Tier {tierNum} · {getTierTitle(tierNum, cadet.gender)} · {BRAND.name}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.shareTotal, { color: tierColor }]}>{fitnessRating(cadet)}</Text>
                  <Text style={TYPE.caption}>Fitness Rating</Text>
                </View>
              </View>
              <View style={styles.shareGrid}>
                <PB meta={EVENT_META.pushup} score={cadet.bestPushupScore} value={cadet.bestPushupReps ? `${cadet.bestPushupReps} reps` : '—'} />
                <PB meta={EVENT_META.plank} score={cadet.bestPlankScore}
                  value={cadet.bestPlankDisplay || (cadet.bestPlankSeconds != null ? formatPlankTime(cadet.bestPlankSeconds) : '—')} />
                <PB meta={EVENT_META.mile} score={cadet.bestMileScore}
                  value={cadet.bestMileDisplay || (cadet.bestMileSeconds != null ? formatMileTime(cadet.bestMileSeconds) : '—')} />
              </View>
              <View style={styles.shareFoot}>
                <Text style={TYPE.caption}>{cadet.totalSessions || 0} sessions</Text>
                <Text style={TYPE.caption}>{cadet.streak || 0}-day streak</Text>
                <Text style={TYPE.caption}>{(cadet.lancerScore || 0).toLocaleString()} Lancer pts</Text>
              </View>
            </View>
          </ViewShot>

          <SectionHeader title="GOALS" action={editingGoals ? 'Save' : 'Edit'} onAction={editingGoals ? saveGoals : () => setEditingGoals(true)} />
          <Card>
            {[
              { key: 'pushupScore', meta: EVENT_META.pushup, current: cadet.bestPushupScore || 0 },
              { key: 'plankScore', meta: EVENT_META.plank, current: cadet.bestPlankScore || 0 },
              { key: 'mileScore', meta: EVENT_META.mile, current: cadet.bestMileScore || 0 },
            ].map(({ key, meta, current }, i) => {
              const goal = parseInt((cadet.goals || {})[key], 10) || 0;
              const pct = goal > 0 ? Math.min(current / goal, 1) : 0;
              return (
                <View key={key} style={[styles.goalRow, i > 0 && { marginTop: SPACING.md }]}>
                  <View style={styles.goalHead}>
                    <Ionicons name={meta.icon} size={16} color={meta.color} />
                    <Text style={styles.goalLabel}>{meta.label}</Text>
                    {editingGoals ? (
                      <TextInput
                        style={styles.goalInput}
                        value={goalInputs[key]}
                        onChangeText={v => setGoalInputs(p => ({ ...p, [key]: v.replace(/[^0-9]/g, '') }))}
                        keyboardType="number-pad"
                        placeholder="Goal pts"
                        placeholderTextColor={COLORS.textFaint}
                        maxLength={3}
                        accessibilityLabel={`${meta.label} goal`}
                      />
                    ) : (
                      <Text style={TYPE.caption}>{goal > 0 ? `${current} / ${goal} pts` : `${current} pts · no goal`}</Text>
                    )}
                  </View>
                  {!editingGoals && goal > 0 ? (
                    <ProgressBar value={pct} color={pct >= 1 ? COLORS.success : meta.color} height={6} style={{ marginTop: 6 }} />
                  ) : null}
                </View>
              );
            })}
          </Card>

          <SectionHeader title="PROGRESS" />
          <ProgressChart uid={cadet.id} tierColor={tierColor} />

          <SectionHeader title="SESSION HISTORY" />
          {sessions.length === 0 ? (
            <Card><EmptyState icon="time-outline" title="No sessions yet" text="Finish a session in Train and it shows up here." /></Card>
          ) : (
            <>
              {(showAllSessions ? sessions : sessions.slice(0, 5)).map(s => {
                const m = EVENT_META[s.type] || { label: s.type, icon: 'fitness', color: COLORS.textDim };
                const d = s.createdAt?.toDate?.();
                return (
                  <ListRow key={s.id} icon={m.icon} iconColor={m.color} title={m.label}
                    subtitle={d ? d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : ''}
                    right={`${s.score ?? 0} pts`} />
                );
              })}
              {sessions.length > 5 ? (
                <Button variant="ghost" title={showAllSessions ? 'Show less' : `Show all ${sessions.length}`}
                  onPress={() => setShowAllSessions(v => !v)} />
              ) : null}
            </>
          )}
        </>
      )}

      {view === 'awards' && (
        <>
          <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            <Card style={{ flex: 1 }}>
              <StatTile value={visibleBadges.filter(b => earned.has(b.id)).length} label="Badges" color={COLORS.gold} />
            </Card>
            <Card style={{ flex: 1 }}>
              <StatTile value={ribbonCount} label="Ribbons" color={COLORS.primary} />
            </Card>
          </View>

          {BADGE_CATEGORIES.map(cat => {
            const list = visibleBadges.filter(b => b.category === cat.key);
            if (!list.length) return null;
            const have = list.filter(b => earned.has(b.id)).length;
            return (
              <View key={cat.key}>
                <SectionHeader title={`${cat.label.toUpperCase()} · ${have}/${list.length}`} />
                <View style={styles.badgeGrid}>
                  {list.map(b => {
                    const got = earned.has(b.id);
                    return (
                      <TouchableOpacity key={b.id} style={[styles.badge, !got && styles.badgeLocked]}
                        onPress={() => setSelectedBadge(b)} accessibilityRole="button"
                        accessibilityLabel={`${b.name}, ${got ? 'earned' : 'locked'}`}>
                        <BadgeIcon badge={b} size={44} locked={!got} />
                        <Text style={[styles.badgeName, !got && { color: COLORS.textDim }]} numberOfLines={2}>{b.name}</Text>
                        {!got ? <Ionicons name="lock-closed" size={11} color={COLORS.textFaint} style={styles.badgeLock} /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            );
          })}

          <SectionHeader title="RIBBONS & CADET CHALLENGE" />
          <ListRow icon="ribbon-outline" iconColor={COLORS.primary} title="Ribbon rack"
            subtitle="Build and view your JROTC ribbon rack" onPress={() => navigation.navigate('RibbonRack')} />
          <ListRow icon="clipboard-outline" iconColor={COLORS.success} title="Cadet Challenge results"
            subtitle="Percentiles by season and ribbon eligibility" onPress={() => navigation.navigate('CadetChallenge')} />
        </>
      )}

      {view === 'settings' && (
        <>
          <AccountRow onSaved={() => toast.show('Account saved')} />
          <ListRow icon="create-outline" iconColor={COLORS.primary} title="Edit profile"
            subtitle="Nickname, rank, company and teams" onPress={() => { resetEdit(); setEditing(true); }} />
          <ListRow icon="image-outline" iconColor={COLORS.info} title="Change photo" onPress={pickProfilePhoto} />
          <ListRow icon="qr-code-outline" iconColor={COLORS.secondary} title="Share the app"
            subtitle={`QR code so other cadets can install ${BRAND.name}`} onPress={() => navigation.navigate('ShareApp')} />
          <ListRow icon="trophy-outline" iconColor={tierColor} title="All ranks" subtitle="What each tier needs"
            onPress={() => setShowRanks(true)} />
          {cadet.isAdmin ? (
            <>
              <SectionHeader title="STAFF" />
              <ListRow icon="shield-checkmark-outline" iconColor={COLORS.warning} title="Admin panel"
                subtitle="Cadets, challenges, events, scores and config" onPress={() => navigation.navigate('Admin')} />
            </>
          ) : null}
          <SectionHeader title="YOUR DETAILS" />
          <Card>
            <Detail label="Full name" value={cadet.fullName} />
            <Detail label="Gender" value={cadet.gender} />
            <Detail label="Age" value={cadet.age} />
            <Detail label="Teams" value={(cadet.specialTeams || []).join(', ') || 'None'} />
          </Card>
          <Text style={[TYPE.caption, { textAlign: 'center', marginTop: SPACING.lg }]}>
            {BRAND.name}
          </Text>
        </>
      )}

      {/* Ranks sheet */}
      <Modal visible={showRanks} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowRanks(false)}>
        <RanksList cadet={cadet} onClose={() => setShowRanks(false)} />
      </Modal>

      {/* Edit profile */}
      <Modal visible={editing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditing(false)}>
        <EditProfile data={editData} onChange={setEditData} onSave={saveEdit} onCancel={() => setEditing(false)} />
      </Modal>

      {/* Badge detail */}
      <Sheet visible={!!selectedBadge} onClose={() => setSelectedBadge(null)}>
        {selectedBadge ? (
          <View style={{ alignItems: 'center', gap: SPACING.sm }}>
            <BadgeIcon badge={selectedBadge} size={84} locked={!earned.has(selectedBadge.id)} />
            <Text style={TYPE.heading}>{selectedBadge.name}</Text>
            <Text style={[TYPE.body, { textAlign: 'center' }]}>{selectedBadge.desc}</Text>
            <Text style={[TYPE.caption, { color: earned.has(selectedBadge.id) ? COLORS.success : COLORS.textDim }]}>
              {BADGE_LEVELS[selectedBadge.level]?.label || 'Bronze'} · {earned.has(selectedBadge.id) ? 'Earned' : 'Not earned yet'}
            </Text>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

function PB({ meta, value, score }) {
  return (
    <View style={styles.pb}>
      <Ionicons name={meta.icon} size={18} color={meta.color} />
      <Text style={styles.pbValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[styles.pbScore, { color: meta.color }]}>{score || 0} pts</Text>
      <Text style={TYPE.caption}>{meta.label}</Text>
    </View>
  );
}

function Detail({ label, value }) {
  return (
    <View style={styles.detail}>
      <Text style={TYPE.caption}>{label}</Text>
      <Text style={styles.detailValue} numberOfLines={2}>{value ?? '—'}</Text>
    </View>
  );
}

function RanksList({ cadet, onClose }) {
  const tierNum = cadet.tier || 1;
  const sessions = cadet.totalSessions || 0;
  const streak = cadet.streak || 0;
  const rating = fitnessRating(cadet);
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <View style={styles.modalHead}>
        <Text style={TYPE.heading}>Rank tiers</Text>
        <TouchableOpacity onPress={onClose} hitSlop={10}><Text style={styles.modalAction}>Close</Text></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: SPACING.xxxl }}>
        <Text style={[TYPE.caption, { marginBottom: SPACING.md }]}>
          Ranks come from your Fitness Rating (best push-up + plank + mile), how much you train, and your streak. Once you earn a rank you keep it.{'\n'}
          You: {rating} rating · {sessions} sessions · {streak}-day streak
        </Text>
        {TIERS.map(t => {
          const unlocked = tierNum >= t.id;
          const current = tierNum === t.id;
          const tc = TIER_COLORS[t.id];
          const checks = tierChecks(t.id, cadet);
          return (
            <View key={t.id} style={[styles.tierCard, { borderColor: current ? tc : COLORS.border }]}>
              <View style={styles.tierHead}>
                <View style={!unlocked && { opacity: 0.35 }}>
                  <RankEmblem tier={t.id} size={40} />
                </View>
                <Text style={[styles.tierTitle, { color: unlocked ? tc : COLORS.textDim }]}>{getTierTitle(t.id, cadet.gender)}</Text>
                {current ? <Text style={[styles.you, { backgroundColor: tc }]}>YOU</Text> : null}
                <View style={{ flex: 1 }} />
                <Ionicons name={unlocked ? 'checkmark-circle' : 'lock-closed'} size={18} color={unlocked ? COLORS.success : COLORS.textFaint} />
              </View>
              <Text style={[TYPE.caption, { marginTop: 4 }]}>{t.desc}</Text>
              {!unlocked && checks.length > 0 ? (
                <View style={{ marginTop: SPACING.sm, gap: 4 }}>
                  {checks.map((c, i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name={c.met ? 'checkmark' : 'ellipse-outline'} size={14} color={c.met ? COLORS.success : COLORS.textDim} />
                      <Text style={[TYPE.caption, { flex: 1, color: c.met ? COLORS.textMuted : COLORS.textDim }]}>{c.label}</Text>
                      {c.value ? <Text style={TYPE.caption}>{c.value}</Text> : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function EditProfile({ data, onChange, onSave, onCancel }) {
  const teams = data.specialTeams || [];
  const toggleTeam = t => onChange({ ...data, specialTeams: teams.includes(t) ? teams.filter(x => x !== t) : [...teams, t] });
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <View style={styles.modalHead}>
        <TouchableOpacity onPress={onCancel} hitSlop={10}><Text style={[styles.modalAction, { color: COLORS.textMuted }]}>Cancel</Text></TouchableOpacity>
        <Text style={TYPE.heading}>Edit profile</Text>
        <TouchableOpacity onPress={onSave} hitSlop={10}><Text style={styles.modalAction}>Save</Text></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: SPACING.xxxl }} keyboardShouldPersistTaps="handled">
        <Text style={styles.fieldLabel}>Nickname (shown on leaderboards)</Text>
        <TextInput style={styles.input} value={data.nickname} onChangeText={v => onChange({ ...data, nickname: v })} maxLength={20} />
        <Text style={styles.fieldLabel}>JROTC rank</Text>
        <TextInput style={styles.input} value={data.jrotcRank} onChangeText={v => onChange({ ...data, jrotcRank: v })}
          maxLength={20} autoCapitalize="characters" placeholder="C/PVT" placeholderTextColor={COLORS.textFaint} />
        <Text style={styles.fieldLabel}>Company</Text>
        <View style={styles.chips}>
          {COMPANIES.map(c => <Chip key={c} label={c} selected={data.company === c} onPress={() => onChange({ ...data, company: c })} />)}
        </View>
        <Text style={styles.fieldLabel}>Special teams</Text>
        <View style={styles.chips}>
          {EDITABLE_TEAMS.map(t => <Chip key={t} label={t} selected={teams.includes(t)} onPress={() => toggleTeam(t)} />)}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  idRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.base, marginVertical: SPACING.base },
  photo: { width: 72, height: 72, borderRadius: 36, borderWidth: 2 },
  photoEmpty: { backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center' },
  photoInitial: { fontFamily: FONTS.heading, fontSize: SIZES.xxl },
  photoEdit: {
    position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: 12,
    backgroundColor: COLORS.surfaceRaised, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: COLORS.background,
  },
  nickname: { fontFamily: FONTS.heading, fontSize: SIZES.xxl, color: COLORS.text },
  injured: { fontFamily: FONTS.body, fontSize: SIZES.xs, color: COLORS.danger, fontWeight: '700' },

  shareCard: { backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, borderWidth: 1, padding: SPACING.base, marginBottom: SPACING.md },
  shareHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  shareName: { fontFamily: FONTS.heading, fontSize: SIZES.xl },
  shareTotal: { fontFamily: FONTS.display, fontSize: SIZES.xxxl, lineHeight: 42 },
  shareGrid: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.base },
  shareFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACING.md, paddingTop: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.border },
  pb: { flex: 1, alignItems: 'center', backgroundColor: COLORS.surfaceAlt, borderRadius: RADIUS.md, paddingVertical: SPACING.md, gap: 2 },
  pbValue: { fontFamily: FONTS.display, fontSize: SIZES.lg, color: COLORS.text },
  pbScore: { fontFamily: FONTS.body, fontSize: SIZES.xs, fontWeight: '700' },

  goalRow: {},
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  goalLabel: { flex: 1, fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text, fontWeight: '600' },
  goalInput: {
    minWidth: 90, minHeight: 40, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceAlt, color: COLORS.text, paddingHorizontal: SPACING.sm, fontFamily: FONTS.body, fontSize: SIZES.md, textAlign: 'center',
  },

  badgePeekHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badgePeek: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm, flexWrap: 'wrap' },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  badge: {
    width: '31.5%', minHeight: 96, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.gold + '55',
    alignItems: 'center', justifyContent: 'center', padding: SPACING.sm, gap: 4,
  },
  badgeLocked: { borderColor: COLORS.border },
  badgeIcon: { fontSize: 30 },
  badgeName: { fontFamily: FONTS.body, fontSize: SIZES.xs, color: COLORS.text, textAlign: 'center', fontWeight: '600' },
  badgeLock: { position: 'absolute', top: 6, right: 6 },

  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACING.md, paddingVertical: 6 },
  detailValue: { flex: 1, textAlign: 'right', fontFamily: FONTS.body, fontSize: SIZES.sm, color: COLORS.text },

  modalHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: SPACING.base, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  modalAction: { fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.primary, fontWeight: '600' },
  tierCard: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.sm, backgroundColor: COLORS.surface },
  tierHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  tierNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tierNumText: { fontFamily: FONTS.display, fontSize: SIZES.sm, color: '#0B0D10' },
  tierTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.lg },
  you: { fontFamily: FONTS.body, fontSize: 11, fontWeight: '800', color: '#0B0D10', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  fieldLabel: { ...TYPE.overline, marginTop: SPACING.lg, marginBottom: SPACING.sm },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, backgroundColor: COLORS.surface,
    color: COLORS.text, paddingHorizontal: SPACING.md, fontFamily: FONTS.body, fontSize: SIZES.base,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
});
