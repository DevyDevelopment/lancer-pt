/**
 * CompEventScreen — Admin creates / edits a competition event.
 *
 * route.params:
 *   existing?: CompEvent object to edit (omit for new)
 *   compPTCadets: array of { id, fullName, nickname, gender } with isCompPT
 */
import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Alert, Modal, FlatList, ActivityIndicator,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { getPushupScore } from '../../data/pushupScores';
import { getPlankScore, formatPlankTime } from '../../data/plankScores';
import { getMileScore, formatMileTime } from '../../data/mileScores';
import {
  saveCompEvent, updateCompEvent, saveCompPTSession, getLastCompScore,
} from '../../firebase/firestoreService';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function parseTime(str) {
  if (!str?.trim()) return null;
  const parts = str.trim().split(':');
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10);
    const s = parseInt(parts[1], 10);
    if (!Number.isNaN(m) && !Number.isNaN(s)) return m * 60 + s;
  }
  const n = parseInt(str, 10);
  return Number.isNaN(n) ? null : n;
}

// scoreMode: 'events' (individual events) | 'raw' (manual total points)
function computeMemberScore(m, gender) {
  if (m.scoreMode === 'raw') {
    const total = parseInt(m.rawScore, 10) || 0;
    return { pushupScore: null, plankScore: null, mileScore: null, plankSecs: null, mileSecs: null, total };
  }
  const pushupReps  = parseInt(m.pushupRaw, 10);
  const pushupScore = !isNaN(pushupReps) && pushupReps > 0 ? getPushupScore(pushupReps, gender) : null;
  const plankSecs   = parseTime(m.plankRaw);
  const plankScore  = plankSecs != null && plankSecs > 0 ? getPlankScore(plankSecs, gender)     : null;
  const mileSecs    = parseTime(m.mileRaw);
  const mileScore   = mileSecs  != null && mileSecs  > 0 ? getMileScore(mileSecs, gender)       : null;
  const total       = (pushupScore ?? 0) + (plankScore ?? 0) + (mileScore ?? 0);
  return { pushupScore, plankSecs, plankScore, mileSecs, mileScore, total };
}

// ─── Member Score Row ─────────────────────────────────────────────────────────

function MemberRow({ member, onChange, onRemove }) {
  const gender = member.gender || 'Male';
  const isRaw  = member.scoreMode === 'raw';
  const { pushupScore, plankScore, mileScore, total } = computeMemberScore(member, gender);

  return (
    <View style={row.container}>
      {/* Name + mode toggle + remove */}
      <View style={row.nameRow}>
        <Text style={row.name} numberOfLines={1}>{member.nickname || member.fullName}</Text>
        <Text style={row.gender}>{gender}</Text>

        {/* Events / Raw toggle */}
        <View style={row.modeToggle}>
          <TouchableOpacity
            style={[row.modeBtn, !isRaw && row.modeBtnActive]}
            onPress={() => onChange({ ...member, scoreMode: 'events' })}
          >
            <Text style={[row.modeTxt, !isRaw && row.modeTxtActive]}>Events</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[row.modeBtn, isRaw && row.modeBtnActive]}
            onPress={() => onChange({ ...member, scoreMode: 'raw' })}
          >
            <Text style={[row.modeTxt, isRaw && row.modeTxtActive]}>Raw pts</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={onRemove} style={row.removeBtn}>
          <Text style={row.removeText}>x</Text>
        </TouchableOpacity>
      </View>

      {isRaw ? (
        /* ── Raw score input ── */
        <View style={row.rawRow}>
          <TextInput
            style={[row.input, row.rawInput]}
            value={member.rawScore || ''}
            onChangeText={v => onChange({ ...member, rawScore: v })}
            placeholder="total points"
            placeholderTextColor={COLORS.textDim}
            keyboardType="numeric"
          />
          <Text style={row.rawPts}>
            {total > 0 ? `${total} pts` : '— pts'}
          </Text>
        </View>
      ) : (
        /* ── Individual events inputs ── */
        <View style={row.inputsRow}>
          <View style={row.inputCol}>
            <TextInput
              style={row.input}
              value={member.pushupRaw || ''}
              onChangeText={v => onChange({ ...member, pushupRaw: v })}
              placeholder="reps"
              placeholderTextColor={COLORS.textDim}
              keyboardType="numeric"
            />
            {pushupScore != null
              ? <Text style={[row.pts, { color: COLORS.secondary }]}>{pushupScore} pts</Text>
              : <Text style={row.ptsLabel}>PUSH-UPS</Text>}
          </View>
          <View style={row.inputCol}>
            <TextInput
              style={row.input}
              value={member.plankRaw || ''}
              onChangeText={v => onChange({ ...member, plankRaw: v })}
              placeholder="M:SS"
              placeholderTextColor={COLORS.textDim}
              keyboardType="numbers-and-punctuation"
            />
            {plankScore != null
              ? <Text style={[row.pts, { color: COLORS.primary }]}>{plankScore} pts</Text>
              : <Text style={row.ptsLabel}>PLANK</Text>}
          </View>
          <View style={row.inputCol}>
            <TextInput
              style={row.input}
              value={member.mileRaw || ''}
              onChangeText={v => onChange({ ...member, mileRaw: v })}
              placeholder="M:SS"
              placeholderTextColor={COLORS.textDim}
              keyboardType="numbers-and-punctuation"
            />
            {mileScore != null
              ? <Text style={[row.pts, { color: COLORS.success }]}>{mileScore} pts</Text>
              : <Text style={row.ptsLabel}>MILE</Text>}
          </View>
          <View style={row.totalCol}>
            <Text style={row.totalVal}>{total > 0 ? total : '—'}</Text>
            <Text style={row.totalLabel}>pts</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const row = StyleSheet.create({
  container: {
    backgroundColor: COLORS.background, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.sm, marginBottom: SPACING.xs,
  },
  nameRow:    { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.xs, gap: 6 },
  name:       { fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.text, flex: 1 },
  gender:     { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim },
  removeBtn:  { padding: 4 },
  removeText: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.danger },

  modeToggle:    { flexDirection: 'row', borderRadius: 6, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
  modeBtn:       { paddingHorizontal: 7, paddingVertical: 3, backgroundColor: 'transparent' },
  modeBtnActive: { backgroundColor: COLORS.primary },
  modeTxt:       { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.textDim, letterSpacing: 0.5 },
  modeTxtActive: { color: COLORS.onPrimary },

  rawRow:    { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  rawInput:  { flex: 1, textAlign: 'left' },
  rawPts:    { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.accent, minWidth: 60, textAlign: 'right' },

  inputsRow: { flexDirection: 'row', gap: SPACING.xs, alignItems: 'flex-start' },
  inputCol:  { flex: 1, alignItems: 'center' },
  input: {
    width: '100%', backgroundColor: COLORS.surface, borderRadius: RADIUS.sm,
    borderWidth: 1, borderColor: COLORS.border, color: COLORS.text,
    fontFamily: FONTS.regular, fontSize: SIZES.xs, padding: 6, textAlign: 'center',
  },
  pts:        { fontFamily: FONTS.heading, fontSize: SIZES.xs, marginTop: 2 },
  ptsLabel:   { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1, marginTop: 2 },
  totalCol:   { alignItems: 'center', justifyContent: 'center', minWidth: 44 },
  totalVal:   { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.accent },
  totalLabel: { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
});

// ─── Cadet Picker Modal ───────────────────────────────────────────────────────

function CadetPicker({ visible, cadets, alreadyAdded, onPick, onClose }) {
  const available = cadets.filter(c => !alreadyAdded.includes(c.id));
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={{ flex: 1, backgroundColor: COLORS.background }}>
        <View style={picker.header}>
          <TouchableOpacity onPress={onClose}><Text style={picker.cancel}>Cancel</Text></TouchableOpacity>
          <Text style={picker.title}>SELECT CADET</Text>
          <View style={{ width: 60 }} />
        </View>
        {available.length === 0 ? (
          <Text style={picker.empty}>All comp PT cadets already added.</Text>
        ) : (
          <FlatList
            data={available}
            keyExtractor={c => c.id}
            contentContainerStyle={{ padding: SPACING.base }}
            renderItem={({ item }) => (
              <TouchableOpacity style={picker.row} onPress={() => { onPick(item); onClose(); }}>
                <Text style={picker.cadetName}>{item.fullName}</Text>
                <Text style={picker.cadetSub}>{item.jrotcRank} · {item.gender}</Text>
              </TouchableOpacity>
            )}
          />
        )}
      </View>
    </Modal>
  );
}

const picker = StyleSheet.create({
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: SPACING.base, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  cancel:     { fontFamily: FONTS.regular, fontSize: SIZES.base, color: COLORS.textMuted },
  title:      { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text, letterSpacing: 2 },
  empty:      { fontFamily: FONTS.regular, color: COLORS.textDim, textAlign: 'center', padding: SPACING.xl },
  row: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1,
    borderColor: COLORS.border, padding: SPACING.md, marginBottom: SPACING.xs,
  },
  cadetName: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text },
  cadetSub:  { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 2 },
});

// ─── Custom Member Modal ──────────────────────────────────────────────────────

function CustomMemberModal({ visible, onAdd, onClose }) {
  const [name,   setName]   = useState('');
  const [gender, setGender] = useState('Male');

  function handleAdd() {
    if (!name.trim()) { Alert.alert('Name required'); return; }
    onAdd({
      id:       'custom_' + Date.now(),
      fullName:  name.trim(),
      nickname:  name.trim(),
      gender,
      isCustom:  true,
    });
    setName('');
    setGender('Male');
    onClose();
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" transparent>
      <View style={cm.backdrop}>
        <View style={cm.sheet}>
          <Text style={cm.title}>ADD CUSTOM MEMBER</Text>
          <Text style={cm.sub}>For members not in the roster</Text>

          <Text style={cm.label}>NAME</Text>
          <TextInput
            style={cm.input}
            value={name}
            onChangeText={setName}
            placeholder="Full name"
            placeholderTextColor={COLORS.textDim}
            autoFocus
          />

          <Text style={cm.label}>GENDER</Text>
          <View style={cm.genderRow}>
            {['Male', 'Female'].map(g => (
              <TouchableOpacity
                key={g}
                style={[cm.genderBtn, gender === g && cm.genderBtnActive]}
                onPress={() => setGender(g)}
              >
                <Text style={[cm.genderTxt, gender === g && cm.genderTxtActive]}>{g}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={cm.btnRow}>
            <TouchableOpacity style={cm.cancelBtn} onPress={onClose}>
              <Text style={cm.cancelTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={cm.addBtn} onPress={handleAdd}>
              <Text style={cm.addTxt}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const cm = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: SPACING.xl, paddingBottom: 40,
  },
  title:  { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text, letterSpacing: 3, marginBottom: 4 },
  sub:    { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginBottom: SPACING.base },
  label:  { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.background, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, color: COLORS.text,
    fontFamily: FONTS.regular, fontSize: SIZES.base, padding: SPACING.md, marginBottom: SPACING.base,
  },
  genderRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.xl },
  genderBtn: {
    flex: 1, padding: SPACING.sm, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  genderBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  genderTxt:       { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.textDim, letterSpacing: 1 },
  genderTxtActive: { color: COLORS.onPrimary },
  btnRow:    { flexDirection: 'row', gap: SPACING.sm },
  cancelBtn: { flex: 1, padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  cancelTxt: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.textDim },
  addBtn:    { flex: 1, padding: SPACING.md, borderRadius: RADIUS.md, backgroundColor: COLORS.accent, alignItems: 'center' },
  addTxt:    { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.background },
});

// ─── Team Section ─────────────────────────────────────────────────────────────

function TeamSection({ team, members, allCadets, alreadyAdded, onMemberChange, onRemoveMember, onAddMember, onTeamNameChange, accentColor }) {
  const [showPicker, setShowPicker] = useState(false);
  const [showCustom, setShowCustom] = useState(false);

  const teamTotal = members.reduce((sum, m) => {
    const { total } = computeMemberScore(m, m.gender);
    return sum + total;
  }, 0);

  return (
    <View style={[teamSec.container, { borderColor: accentColor + '66' }]}>
      <View style={teamSec.titleRow}>
        <TextInput
          style={[teamSec.teamName, { color: accentColor }]}
          value={team}
          onChangeText={onTeamNameChange}
          placeholder="Team Name"
          placeholderTextColor={COLORS.textDim}
        />
        <Text style={[teamSec.total, { color: accentColor }]}>{teamTotal} pts</Text>
      </View>

      {members.map((m, i) => (
        <MemberRow
          key={m.id}
          member={m}
          onChange={updated => onMemberChange(i, updated)}
          onRemove={() => onRemoveMember(i)}
        />
      ))}

      {/* Add buttons row */}
      <View style={teamSec.addRow}>
        <TouchableOpacity
          style={[teamSec.addBtn, { borderColor: accentColor + '88', flex: 1 }]}
          onPress={() => setShowPicker(true)}
        >
          <Text style={[teamSec.addText, { color: accentColor }]}>+ From Roster</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[teamSec.addBtn, { borderColor: COLORS.textDim + '66', flex: 1 }]}
          onPress={() => setShowCustom(true)}
        >
          <Text style={[teamSec.addText, { color: COLORS.textDim }]}>+ Custom</Text>
        </TouchableOpacity>
      </View>

      <CadetPicker
        visible={showPicker}
        cadets={allCadets}
        alreadyAdded={alreadyAdded}
        onPick={onAddMember}
        onClose={() => setShowPicker(false)}
      />
      <CustomMemberModal
        visible={showCustom}
        onAdd={onAddMember}
        onClose={() => setShowCustom(false)}
      />
    </View>
  );
}

const teamSec = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1.5, padding: SPACING.base, marginBottom: SPACING.base,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  teamName: { fontFamily: FONTS.heading, fontSize: SIZES.xl, letterSpacing: 2, flex: 1 },
  total:    { fontFamily: FONTS.heading, fontSize: SIZES.xxl },
  addRow:   { flexDirection: 'row', gap: SPACING.xs, marginTop: SPACING.xs },
  addBtn: {
    borderWidth: 1, borderRadius: RADIUS.md, padding: SPACING.sm,
    alignItems: 'center', borderStyle: 'dashed',
  },
  addText: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, letterSpacing: 2 },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function CompEventScreen({ navigation, route }) {
  const { existing, compPTCadets = [] } = route.params || {};
  const isEditing = !!existing;

  const [eventName, setEventName] = useState(existing?.name || '');
  const [team1Name, setTeam1Name] = useState(existing?.team1?.name || 'Team 1');
  const [team2Name, setTeam2Name] = useState(existing?.team2?.name || 'Team 2');
  const [team1Members, setTeam1Members] = useState(
    (existing?.team1?.members || []).map(m => ({
      ...m,
      scoreMode: m.scoreMode || 'events',
      pushupRaw: String(m.pushupReps || ''),
      plankRaw:  m.plankSeconds ? formatPlankTime(m.plankSeconds) : '',
      mileRaw:   m.mileSeconds  ? formatMileTime(m.mileSeconds)   : '',
      rawScore:  m.scoreMode === 'raw' ? String(m.totalScore || '') : '',
    }))
  );
  const [team2Members, setTeam2Members] = useState(
    (existing?.team2?.members || []).map(m => ({
      ...m,
      scoreMode: m.scoreMode || 'events',
      pushupRaw: String(m.pushupReps || ''),
      plankRaw:  m.plankSeconds ? formatPlankTime(m.plankSeconds) : '',
      mileRaw:   m.mileSeconds  ? formatMileTime(m.mileSeconds)   : '',
      rawScore:  m.scoreMode === 'raw' ? String(m.totalScore || '') : '',
    }))
  );
  const [saving, setSaving] = useState(false);

  const allAddedIds = [...team1Members, ...team2Members].map(m => m.id).filter(Boolean);

  function blankMember(c) {
    return { ...c, scoreMode: 'events', pushupRaw: '', plankRaw: '', mileRaw: '', rawScore: '' };
  }

  function buildMemberPayload(m) {
    if (m.scoreMode === 'raw') {
      const totalScore = parseInt(m.rawScore, 10) || 0;
      return {
        uid:        m.isCustom ? null : (m.id || null),
        name:       m.nickname || m.fullName,
        fullName:   m.fullName,
        gender:     m.gender,
        scoreMode:  'raw',
        totalScore,
      };
    }
    const pushupReps  = parseInt(m.pushupRaw, 10) || null;
    const plankSecs   = parseTime(m.plankRaw);
    const mileSecs    = parseTime(m.mileRaw);
    const pushupScore = pushupReps && pushupReps > 0 ? getPushupScore(pushupReps, m.gender) : null;
    const plankScore  = plankSecs  != null && plankSecs > 0 ? getPlankScore(plankSecs, m.gender) : null;
    const mileScore   = mileSecs   != null && mileSecs  > 0 ? getMileScore(mileSecs, m.gender)  : null;
    const totalScore  = (pushupScore ?? 0) + (plankScore ?? 0) + (mileScore ?? 0);
    return {
      uid:          m.isCustom ? null : (m.id || null),
      name:         m.nickname || m.fullName,
      fullName:     m.fullName,
      gender:       m.gender,
      scoreMode:    'events',
      pushupReps:   pushupReps ?? null,
      pushupScore:  pushupScore ?? null,
      plankSeconds: plankSecs  ?? null,
      plankScore:   plankScore ?? null,
      mileSeconds:  mileSecs   ?? null,
      mileScore:    mileScore  ?? null,
      totalScore,
    };
  }

  async function handleSave() {
    if (!eventName.trim()) {
      Alert.alert('Name Required', 'Enter a competition name before saving.');
      return;
    }
    if (team1Members.length === 0 || team2Members.length === 0) {
      Alert.alert('Teams Required', 'Both teams must have at least one member before saving.');
      return;
    }

    setSaving(true);
    try {
      const t1Members = team1Members.map(buildMemberPayload);
      const t2Members = team2Members.map(buildMemberPayload);
      const t1Total   = t1Members.reduce((s, m) => s + m.totalScore, 0);
      const t2Total   = t2Members.reduce((s, m) => s + m.totalScore, 0);
      const winner    = t1Total > t2Total ? 'team1' : t2Total > t1Total ? 'team2' : 'tie';

      const prevScores = {};
      for (const m of [...t1Members, ...t2Members]) {
        if (m.uid) {
          prevScores[m.uid] = await getLastCompScore(m.uid).catch(() => null);
        }
      }

      const payload = {
        name:  eventName.trim(),
        date:  new Date().toISOString().split('T')[0],
        team1: { name: team1Name, members: t1Members, total: t1Total },
        team2: { name: team2Name, members: t2Members, total: t2Total },
        prevScores,
        winner,
      };

      let savedId = existing?.id ?? null;
      if (isEditing) {
        await updateCompEvent(existing.id, payload);
      } else {
        savedId = await saveCompEvent(payload);
      }

      // Save to personal compPTSessions for NEW events only (not edits — would duplicate)
      if (!isEditing) for (const m of [...t1Members, ...t2Members]) {
        if (m.uid && m.totalScore > 0) {
          await saveCompPTSession(m.uid, {
            mode:         'competition',
            eventName:    eventName.trim(),
            scoreMode:    m.scoreMode,
            pushupReps:   m.pushupReps   ?? null,
            pushupScore:  m.pushupScore  ?? null,
            plankSeconds: m.plankSeconds ?? null,
            plankScore:   m.plankScore   ?? null,
            mileSeconds:  m.mileSeconds  ?? null,
            mileScore:    m.mileScore    ?? null,
            totalScore:   m.totalScore,
            gender:       m.gender,
          }).catch(() => {});
        }
      }

      const savedEvent = { id: savedId, ...payload };
      Alert.alert(
        isEditing ? 'Updated!' : 'Competition Saved!',
        `${eventName.trim()} has been recorded.`,
        [{
          text: 'OK',
          onPress: () => {
            if (isEditing) {
              navigation.goBack();
            } else {
              navigation.replace('CompEventResults', {
                event: savedEvent,
                compPTCadets,
              });
            }
          },
        }]
      );
    } catch (e) {
      console.error('[CompEvent] save error:', e);
      Alert.alert('Error', 'Could not save competition. Check your connection.');
    }
    setSaving(false);
  }

  const t1Total = team1Members.reduce((s, m) => s + computeMemberScore(m, m.gender).total, 0);
  const t2Total = team2Members.reduce((s, m) => s + computeMemberScore(m, m.gender).total, 0);
  const leader  = t1Total > t2Total ? team1Name : t2Total > t1Total ? team2Name : null;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: 100 }}>
        <Text style={styles.label}>COMPETITION NAME</Text>
        <TextInput
          style={styles.nameInput}
          value={eventName}
          onChangeText={setEventName}
          placeholder="e.g. Regional PT Meet — Spring 2026"
          placeholderTextColor={COLORS.textDim}
        />

        {(t1Total > 0 || t2Total > 0) && (
          <View style={[styles.resultBanner,
            { borderColor: t1Total === t2Total ? COLORS.border : (t1Total > t2Total ? '#4FC3F7' : '#FF8A65') }
          ]}>
            <View style={styles.resultTeamBlock}>
              <Text style={styles.resultTeamName}>{team1Name}</Text>
              <Text style={[styles.resultScore, t1Total > t2Total && { color: '#4FC3F7' }]}>{t1Total}</Text>
            </View>
            <View style={styles.resultVs}>
              <Text style={styles.vsText}>VS</Text>
              <Text style={styles.leadsText}>{leader ? `${leader} leads` : 'TIED'}</Text>
            </View>
            <View style={styles.resultTeamBlock}>
              <Text style={styles.resultTeamName}>{team2Name}</Text>
              <Text style={[styles.resultScore, t2Total > t1Total && { color: '#FF8A65' }]}>{t2Total}</Text>
            </View>
          </View>
        )}

        <TeamSection
          team={team1Name}
          members={team1Members}
          allCadets={compPTCadets}
          alreadyAdded={allAddedIds}
          onMemberChange={(i, updated) => {
            const next = [...team1Members]; next[i] = updated; setTeam1Members(next);
          }}
          onRemoveMember={i => setTeam1Members(team1Members.filter((_, idx) => idx !== i))}
          onAddMember={c => setTeam1Members(prev => [...prev, blankMember(c)])}
          onTeamNameChange={setTeam1Name}
          accentColor="#4FC3F7"
        />

        <TeamSection
          team={team2Name}
          members={team2Members}
          allCadets={compPTCadets}
          alreadyAdded={allAddedIds}
          onMemberChange={(i, updated) => {
            const next = [...team2Members]; next[i] = updated; setTeam2Members(next);
          }}
          onRemoveMember={i => setTeam2Members(team2Members.filter((_, idx) => idx !== i))}
          onAddMember={c => setTeam2Members(prev => [...prev, blankMember(c)])}
          onTeamNameChange={setTeam2Name}
          accentColor="#FF8A65"
        />
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving
            ? <ActivityIndicator color={COLORS.text} />
            : <Text style={styles.saveBtnText}>{isEditing ? 'UPDATE COMPETITION' : 'SAVE COMPETITION'}</Text>
          }
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  label: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2, marginBottom: SPACING.xs },
  nameInput: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1,
    borderColor: COLORS.border, color: COLORS.text,
    fontFamily: FONTS.heading, fontSize: SIZES.lg, letterSpacing: 1,
    padding: SPACING.md, marginBottom: SPACING.base,
  },
  resultBanner: {
    flexDirection: 'row', backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 2, padding: SPACING.base, marginBottom: SPACING.base, alignItems: 'center',
  },
  resultTeamBlock: { flex: 1, alignItems: 'center' },
  resultTeamName:  { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  resultScore:     { fontFamily: FONTS.heading, fontSize: SIZES.xxxl, color: COLORS.text },
  resultVs:        { alignItems: 'center', paddingHorizontal: SPACING.sm },
  vsText:          { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2 },
  leadsText:       { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 2 },
  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    padding: SPACING.base, backgroundColor: COLORS.background,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  saveBtn: {
    backgroundColor: COLORS.accent, borderRadius: RADIUS.md,
    padding: SPACING.base, alignItems: 'center',
  },
  saveBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.background, letterSpacing: 3 },
});
