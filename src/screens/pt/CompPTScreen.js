import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Modal, TextInput, Alert, ActivityIndicator,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { getPushupScore } from '../../data/pushupScores';
import { getPlankScore, formatPlankTime } from '../../data/plankScores';
import { getMileScore, formatMileTime } from '../../data/mileScores';
import {
  listenCompPTSessions, saveCompPTSession, deleteCompPTSession,
  listenCompEvents, getAllCadets,
} from '../../firebase/firestoreService';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function parseTime(str) {
  // Accepts M:SS or MM:SS or raw seconds
  const parts = str.trim().split(':');
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10);
    const s = parseInt(parts[1], 10);
    if (!Number.isNaN(m) && !Number.isNaN(s)) return m * 60 + s;
  }
  const n = parseInt(str, 10);
  return Number.isNaN(n) ? null : n;
}

function formatDate(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function ScoreChip({ label, value, color }) {
  return (
    <View style={[chipStyles.chip, { borderColor: color + '66' }]}>
      <Text style={[chipStyles.val, { color }]}>{value ?? '—'}</Text>
      <Text style={chipStyles.lbl}>{label}</Text>
    </View>
  );
}
const chipStyles = StyleSheet.create({
  chip: { alignItems: 'center', flex: 1, borderWidth: 1, borderRadius: RADIUS.sm, paddingVertical: 4 },
  val:  { fontFamily: FONTS.heading, fontSize: SIZES.base },
  lbl:  { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1, marginTop: 1 },
});

// ─── Log Modal ────────────────────────────────────────────────────────────────

function LogModal({ visible, onClose, onSave, gender, defaultMode = 'practice' }) {
  const [mode,        setMode]        = useState(defaultMode);
  const [eventName,   setEventName]   = useState('');
  const [placement,   setPlacement]   = useState('');
  const [pushupRaw,   setPushupRaw]   = useState('');
  const [plankRaw,    setPlankRaw]    = useState('');
  const [mileRaw,     setMileRaw]     = useState('');
  const [saving,      setSaving]      = useState(false);

  useEffect(() => {
    if (visible) {
      setMode(defaultMode);
      setEventName(''); setPlacement('');
      setPushupRaw(''); setPlankRaw(''); setMileRaw('');
    }
  }, [visible]);

  const pushupReps    = parseInt(pushupRaw, 10) || 0;
  const plankSecs     = parseTime(plankRaw);
  const mileSecs      = parseTime(mileRaw);
  const pushupScore   = pushupReps  > 0                    ? getPushupScore(pushupReps, gender)         : null;
  const plankScore    = plankSecs   != null && plankSecs > 0 ? getPlankScore(plankSecs, gender)         : null;
  const mileScore     = mileSecs    != null && mileSecs > 0  ? getMileScore(mileSecs, gender)           : null;
  const totalScore    = (pushupScore ?? 0) + (plankScore ?? 0) + (mileScore ?? 0);
  const hasAny        = pushupScore != null || plankScore != null || mileScore != null;

  async function handleSave() {
    if (!hasAny) {
      Alert.alert('No Scores', 'Enter at least one event score before saving.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        mode,
        eventName:    mode === 'competition' ? eventName.trim() : '',
        placement:    mode === 'competition' ? (parseInt(placement, 10) || null) : null,
        pushupReps:   pushupReps  > 0 ? pushupReps  : null,
        pushupScore:  pushupScore ?? null,
        plankSeconds: plankSecs   != null && plankSecs > 0 ? plankSecs : null,
        plankScore:   plankScore  ?? null,
        mileSeconds:  mileSecs    != null && mileSecs > 0 ? mileSecs   : null,
        mileScore:    mileScore   ?? null,
        totalScore,
        gender,
      });
      onClose();
    } catch (e) {
      Alert.alert('Error', 'Could not save session.');
    }
    setSaving(false);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={modal.container}>
        <View style={modal.header}>
          <TouchableOpacity onPress={onClose}><Text style={modal.cancel}>Cancel</Text></TouchableOpacity>
          <Text style={modal.title}>LOG SESSION</Text>
          <TouchableOpacity onPress={handleSave} disabled={saving || !hasAny}>
            <Text style={[modal.save, (!hasAny || saving) && { opacity: 0.4 }]}>
              {saving ? '...' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: 60 }}>
          {/* Mode picker */}
          <Text style={modal.label}>SESSION TYPE</Text>
          <View style={modal.modeRow}>
            {(['practice', 'competition']).map(m => (
              <TouchableOpacity
                key={m}
                style={[modal.modeBtn, mode === m && modal.modeBtnActive]}
                onPress={() => setMode(m)}
              >
                <Text style={[modal.modeBtnText, mode === m && modal.modeBtnTextActive]}>
                  {m === 'practice' ? 'PRACTICE' : 'COMPETITION'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {mode === 'competition' && (
            <>
              <Text style={modal.label}>EVENT / MEET NAME</Text>
              <TextInput
                style={modal.input}
                value={eventName}
                onChangeText={setEventName}
                placeholder="e.g. Regional PT Competition"
                placeholderTextColor={COLORS.textDim}
              />
              <Text style={modal.label}>PLACEMENT (optional)</Text>
              <TextInput
                style={modal.input}
                value={placement}
                onChangeText={setPlacement}
                placeholder="e.g. 1"
                placeholderTextColor={COLORS.textDim}
                keyboardType="numeric"
              />
            </>
          )}

          <Text style={[modal.sectionHead, { marginTop: SPACING.base }]}>PUSH-UPS</Text>
          <TextInput
            style={modal.input}
            value={pushupRaw}
            onChangeText={setPushupRaw}
            placeholder="reps (leave blank to skip)"
            placeholderTextColor={COLORS.textDim}
            keyboardType="numeric"
          />
          {pushupScore != null && (
            <Text style={modal.scorePreview}>Score: <Text style={{ color: COLORS.secondary }}>{pushupScore} pts</Text></Text>
          )}

          <Text style={modal.sectionHead}>PLANK</Text>
          <TextInput
            style={modal.input}
            value={plankRaw}
            onChangeText={setPlankRaw}
            placeholder="M:SS or seconds (leave blank to skip)"
            placeholderTextColor={COLORS.textDim}
            keyboardType="numbers-and-punctuation"
          />
          {plankScore != null && (
            <Text style={modal.scorePreview}>Score: <Text style={{ color: COLORS.primary }}>{plankScore} pts</Text>  ({formatPlankTime(plankSecs)})</Text>
          )}

          <Text style={modal.sectionHead}>MILE RUN</Text>
          <TextInput
            style={modal.input}
            value={mileRaw}
            onChangeText={setMileRaw}
            placeholder="M:SS or seconds (leave blank to skip)"
            placeholderTextColor={COLORS.textDim}
            keyboardType="numbers-and-punctuation"
          />
          {mileScore != null && (
            <Text style={modal.scorePreview}>Score: <Text style={{ color: COLORS.success }}>{mileScore} pts</Text>  ({formatMileTime(mileSecs)})</Text>
          )}

          {hasAny && (
            <View style={modal.totalRow}>
              <Text style={modal.totalLabel}>TOTAL</Text>
              <Text style={modal.totalScore}>{totalScore} pts</Text>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const modal = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: SPACING.base, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  cancel: { fontFamily: FONTS.regular, fontSize: SIZES.base, color: COLORS.textMuted },
  title:  { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text, letterSpacing: 3 },
  save:   { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.primary, letterSpacing: 1 },
  label:  { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2, marginBottom: SPACING.xs },
  sectionHead: {
    fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.accent,
    letterSpacing: 2, marginBottom: SPACING.xs, marginTop: SPACING.base,
  },
  modeRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.base },
  modeBtn: {
    flex: 1, padding: SPACING.sm, borderRadius: RADIUS.md,
    borderWidth: 1.5, borderColor: COLORS.border, alignItems: 'center',
  },
  modeBtnActive: { borderColor: COLORS.accent, backgroundColor: COLORS.accent + '22' },
  modeBtnText: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  modeBtnTextActive: { color: COLORS.accent },
  input: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, color: COLORS.text,
    fontFamily: FONTS.regular, fontSize: SIZES.base,
    padding: SPACING.md, marginBottom: SPACING.xs,
  },
  scorePreview: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginBottom: SPACING.sm },
  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1,
    borderColor: COLORS.accent + '66', padding: SPACING.base, marginTop: SPACING.base,
  },
  totalLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.textDim, letterSpacing: 2 },
  totalScore: { fontFamily: FONTS.heading, fontSize: SIZES.xxl, color: COLORS.accent },
});

// ─── Session Card ─────────────────────────────────────────────────────────────

function SessionCard({ session, onDelete }) {
  const isPractice = session.mode === 'practice';
  const accent = isPractice ? COLORS.primary : COLORS.accent;

  return (
    <View style={[card.container, { borderColor: accent + '55' }]}>
      <View style={card.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[card.badge, { color: accent }]}>
            {isPractice ? 'PRACTICE' : 'COMPETITION'}
          </Text>
          {session.eventName ? (
            <Text style={card.eventName}>{session.eventName}</Text>
          ) : null}
          <Text style={card.date}>{formatDate(session.createdAt)}</Text>
        </View>
        <View style={card.rightCol}>
          {session.placement ? (
            <View style={[card.placementBadge, { borderColor: accent }]}>
              <Text style={[card.placementText, { color: accent }]}>#{session.placement}</Text>
            </View>
          ) : null}
          <Text style={card.total}>{session.totalScore}</Text>
          <Text style={card.totalLabel}>pts total</Text>
        </View>
      </View>

      <View style={card.scoresRow}>
        <ScoreChip
          label="PUSH-UPS"
          value={session.pushupReps != null ? `${session.pushupScore} pts` : null}
          color={COLORS.secondary}
        />
        <ScoreChip
          label="PLANK"
          value={session.plankSeconds != null ? `${session.plankScore} pts` : null}
          color={COLORS.primary}
        />
        <ScoreChip
          label="MILE"
          value={session.mileSeconds != null ? `${session.mileScore} pts` : null}
          color={COLORS.success}
        />
      </View>

      {/* Expandable detail row */}
      {(session.pushupReps || session.plankSeconds || session.mileSeconds) ? (
        <View style={card.detailRow}>
          {session.pushupReps    != null && <Text style={card.detail}>{session.pushupReps} reps</Text>}
          {session.plankSeconds  != null && <Text style={card.detail}>{formatPlankTime(session.plankSeconds)}</Text>}
          {session.mileSeconds   != null && <Text style={card.detail}>{formatMileTime(session.mileSeconds)}</Text>}
        </View>
      ) : null}

      <TouchableOpacity style={card.deleteBtn} onPress={onDelete}>
        <Text style={card.deleteText}>Delete</Text>
      </TouchableOpacity>
    </View>
  );
}

const card = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1, padding: SPACING.base, marginBottom: SPACING.sm,
  },
  topRow:   { flexDirection: 'row', alignItems: 'flex-start', marginBottom: SPACING.sm },
  badge:    { fontFamily: FONTS.subheading, fontSize: 12, letterSpacing: 2 },
  eventName:{ fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text, marginTop: 2 },
  date:     { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 2 },
  rightCol: { alignItems: 'flex-end' },
  total:    { fontFamily: FONTS.heading, fontSize: SIZES.xxl, color: COLORS.text },
  totalLabel:{ fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
  placementBadge: {
    borderWidth: 1, borderRadius: RADIUS.round,
    paddingHorizontal: SPACING.sm, paddingVertical: 2, marginBottom: 4,
  },
  placementText: { fontFamily: FONTS.heading, fontSize: SIZES.xs, letterSpacing: 1 },
  scoresRow: { flexDirection: 'row', gap: SPACING.xs, marginBottom: SPACING.xs },
  detailRow: { flexDirection: 'row', gap: SPACING.md, marginTop: 2, marginBottom: 4 },
  detail:    { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim },
  deleteBtn: { alignSelf: 'flex-end', paddingVertical: 4, paddingHorizontal: SPACING.sm },
  deleteText: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.danger },
});

// ─── Stats Banner ─────────────────────────────────────────────────────────────

function StatsBanner({ sessions }) {
  if (!sessions.length) return null;

  const withAll = sessions.filter(s => s.pushupScore && s.plankScore && s.mileScore);
  const best    = withAll.reduce((b, s) => s.totalScore > (b?.totalScore ?? 0) ? s : b, null);
  const recent5 = sessions.slice(0, 5);
  const avg5    = recent5.length
    ? Math.round(recent5.reduce((s, x) => s + (x.totalScore || 0), 0) / recent5.length)
    : null;

  return (
    <View style={banner.row}>
      <View style={banner.cell}>
        <Text style={banner.val}>{sessions.length}</Text>
        <Text style={banner.lbl}>SESSIONS</Text>
      </View>
      <View style={banner.divider} />
      <View style={banner.cell}>
        <Text style={banner.val}>{best ? best.totalScore : '—'}</Text>
        <Text style={banner.lbl}>BEST TOTAL</Text>
      </View>
      <View style={banner.divider} />
      <View style={banner.cell}>
        <Text style={banner.val}>{avg5 ?? '—'}</Text>
        <Text style={banner.lbl}>AVG (LAST 5)</Text>
      </View>
    </View>
  );
}

const banner = StyleSheet.create({
  row: {
    flexDirection: 'row', backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: SPACING.base,
  },
  cell:    { flex: 1, alignItems: 'center', padding: SPACING.sm },
  val:     { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.accent },
  lbl:     { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
  divider: { width: 1, backgroundColor: COLORS.border, marginVertical: SPACING.sm },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

// ─── Team Event Card ──────────────────────────────────────────────────────────

function formatEventDate(str) {
  if (!str) return '';
  const d = new Date(str + 'T12:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function TeamEventCard({ event, onPress }) {
  const t1 = event.team1 || {};
  const t2 = event.team2 || {};
  const isTie = event.winner === 'tie';
  const borderColor = isTie ? COLORS.border : (event.winner === 'team1' ? '#4FC3F7' : '#FF8A65');

  return (
    <TouchableOpacity
      style={[eventCard.container, { borderColor: borderColor + '88' }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={eventCard.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={eventCard.name} numberOfLines={1}>{event.name}</Text>
          <Text style={eventCard.date}>{formatEventDate(event.date)}</Text>
        </View>
        <Text style={[eventCard.winnerTag, { color: borderColor }]}>
          {isTie ? 'TIE' : `${event.winner === 'team1' ? t1.name : t2.name}`}
        </Text>
      </View>
      <View style={eventCard.scoresRow}>
        <View style={[eventCard.teamScore, { borderColor: '#4FC3F7' + '44' }]}>
          <Text style={eventCard.teamName} numberOfLines={1}>{t1.name || 'Team 1'}</Text>
          <Text style={[eventCard.pts, event.winner === 'team1' && { color: '#4FC3F7' }]}>{t1.total ?? 0}</Text>
          <Text style={eventCard.ptsLbl}>pts</Text>
        </View>
        <Text style={eventCard.vs}>VS</Text>
        <View style={[eventCard.teamScore, { borderColor: '#FF8A65' + '44' }]}>
          <Text style={eventCard.teamName} numberOfLines={1}>{t2.name || 'Team 2'}</Text>
          <Text style={[eventCard.pts, event.winner === 'team2' && { color: '#FF8A65' }]}>{t2.total ?? 0}</Text>
          <Text style={eventCard.ptsLbl}>pts</Text>
        </View>
      </View>
      <Text style={eventCard.tapHint}>Tap to see full results →</Text>
    </TouchableOpacity>
  );
}

const eventCard = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1.5, padding: SPACING.base, marginBottom: SPACING.sm,
  },
  topRow:   { flexDirection: 'row', alignItems: 'flex-start', marginBottom: SPACING.sm },
  name:     { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text, letterSpacing: 1, flex: 1 },
  date:     { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 2 },
  winnerTag:{ fontFamily: FONTS.subheading, fontSize: SIZES.xs, letterSpacing: 1, marginLeft: SPACING.sm, marginTop: 2 },
  scoresRow:{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  teamScore:{ flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.sm, padding: SPACING.sm },
  teamName: { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1, marginBottom: 2 },
  pts:      { fontFamily: FONTS.heading, fontSize: SIZES.xxl, color: COLORS.text },
  ptsLbl:   { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
  vs:       { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2 },
  tapHint:  { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, textAlign: 'right', marginTop: SPACING.xs },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function CompPTScreen({ navigation }) {
  const { cadet } = useAuth();
  const isAdmin = cadet?.isAdmin;

  const [tab,          setTab]          = useState('practices');
  const [sessions,     setSessions]     = useState([]);
  const [compEvents,   setCompEvents]   = useState([]);
  const [loadingSess,  setLoadingSess]  = useState(true);
  const [loadingEvts,  setLoadingEvts]  = useState(true);
  const [modalMode,    setModalMode]    = useState('practice');
  const [showModal,    setShowModal]    = useState(false);
  const [compCadets,   setCompCadets]   = useState([]);
  const cadetsLoaded = useRef(false);

  // Personal sessions listener
  useEffect(() => {
    if (!cadet) return;
    const unsub = listenCompPTSessions(
      cadet.id,
      data => { setSessions(data); setLoadingSess(false); },
      () => setLoadingSess(false)
    );
    return unsub;
  }, [cadet?.id]);

  // Team events listener
  useEffect(() => {
    const unsub = listenCompEvents(
      data => { setCompEvents(data); setLoadingEvts(false); },
      () => setLoadingEvts(false)
    );
    return unsub;
  }, []);

  // Lazy-load comp cadets when admin lands on team_events tab
  useEffect(() => {
    if (tab !== 'team_events' || !isAdmin || cadetsLoaded.current) return;
    cadetsLoaded.current = true;
    getAllCadets()
      .then(all => setCompCadets(all.filter(c => c.isCompPT)))
      .catch(() => {});
  }, [tab, isAdmin]);

  const practices    = sessions.filter(s => s.mode === 'practice');
  const competitions = sessions.filter(s => s.mode === 'competition');

  function openLog(mode) {
    setModalMode(mode);
    setShowModal(true);
  }

  async function handleSave(data) {
    await saveCompPTSession(cadet.id, data);
  }

  function confirmDelete(session) {
    Alert.alert(
      'Delete Session',
      'Remove this session from your Comp PT history?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: () => deleteCompPTSession(cadet.id, session.id),
        },
      ]
    );
  }

  // ── Render tab content ─────────────────────────────────────────────────────

  function renderPersonalTab(list, emptyLabel, emptyDesc) {
    if (loadingSess) return <View style={styles.center}><ActivityIndicator color={COLORS.primary} /></View>;
    return (
      <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: 80 }}>
        <StatsBanner sessions={list} />
        {list.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>{tab === 'practices' ? '' : ''}</Text>
            <Text style={styles.emptyTitle}>{emptyLabel}</Text>
            <Text style={styles.emptySub}>{emptyDesc}</Text>
          </View>
        ) : (
          list.map(s => (
            <SessionCard key={s.id} session={s} onDelete={() => confirmDelete(s)} />
          ))
        )}
      </ScrollView>
    );
  }

  function renderTeamEventsTab() {
    if (loadingEvts) return <View style={styles.center}><ActivityIndicator color={COLORS.primary} /></View>;
    return (
      <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: 80 }}>
        {compEvents.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No team events yet</Text>
            <Text style={styles.emptySub}>
              {isAdmin
                ? 'Tap + NEW EVENT below to log your first competition.'
                : 'Ask an officer to log your team competition results here.'}
            </Text>
          </View>
        ) : (
          compEvents.map(e => (
            <TeamEventCard
              key={e.id}
              event={e}
              onPress={() => navigation.navigate('CompEventResults', { event: e, compPTCadets: compCadets })}
            />
          ))
        )}
      </ScrollView>
    );
  }

  // ── FAB label / action ─────────────────────────────────────────────────────

  function getFabProps() {
    if (tab === 'practices')    return { label: '+ LOG PRACTICE',    color: COLORS.primary,  action: () => openLog('practice') };
    if (tab === 'competitions') return { label: '+ LOG COMPETITION', color: COLORS.accent,   action: () => openLog('competition') };
    if (tab === 'team_events' && isAdmin)
      return {
        label: '+ NEW EVENT', color: COLORS.compPT,
        action: () => navigation.navigate('CompEvent', { compPTCadets: compCadets }),
      };
    return null;
  }

  const fab = getFabProps();

  return (
    <View style={styles.container}>
      {/* Tab bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, tab === 'practices' && styles.tabActive]}
          onPress={() => setTab('practices')}
        >
          <Text style={[styles.tabText, tab === 'practices' && styles.tabTextActive]}>
            PRACTICES
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'competitions' && styles.tabActive]}
          onPress={() => setTab('competitions')}
        >
          <Text style={[styles.tabText, tab === 'competitions' && styles.tabTextActive]}>
            MY SCORES
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'team_events' && styles.tabActive]}
          onPress={() => setTab('team_events')}
        >
          <Text style={[styles.tabText, tab === 'team_events' && styles.tabTextActive]}>
            TEAM
          </Text>
        </TouchableOpacity>
      </View>

      {/* Tab content */}
      {tab === 'practices'    && renderPersonalTab(practices, 'No practices logged yet', 'Log your practice sessions to track your progress over time.')}
      {tab === 'competitions' && renderPersonalTab(competitions, 'No competition scores yet', 'Log competition results to track your official scores.')}
      {tab === 'team_events'  && renderTeamEventsTab()}

      {/* FAB */}
      {fab && (
        <View style={styles.fab}>
          <TouchableOpacity
            style={[styles.fabBtn, { backgroundColor: fab.color }]}
            onPress={fab.action}
          >
            <Text style={[styles.fabText, tab === 'team_events' && { color: COLORS.background }]}>
              {fab.label}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <LogModal
        visible={showModal}
        onClose={() => setShowModal(false)}
        onSave={handleSave}
        gender={cadet?.gender || 'Male'}
        defaultMode={modalMode}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },

  tabBar: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: COLORS.border },
  tab: {
    flex: 1, paddingVertical: SPACING.sm, alignItems: 'center',
    borderBottomWidth: 2, borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: COLORS.primary },
  tabText: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  tabTextActive: { color: COLORS.primary },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  empty: { alignItems: 'center', padding: SPACING.xxl },
  emptyIcon:  { fontSize: 48, marginBottom: SPACING.sm },
  emptyTitle: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text, letterSpacing: 2, marginBottom: SPACING.xs },
  emptySub:   { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted, textAlign: 'center', lineHeight: 20 },

  fab: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    padding: SPACING.base, backgroundColor: COLORS.background,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  fabBtn: {
    backgroundColor: COLORS.primary, borderRadius: RADIUS.md,
    padding: SPACING.base, alignItems: 'center',
  },
  fabText: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.onPrimary, letterSpacing: 3 },
});
