import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, TextInput, Alert, Modal, FlatList, ActivityIndicator, Share,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { BRAND } from '../../constants/brand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header as UIHeader, ListRow } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import {
  getAllCadets, adminUpdateCadet, saveCadetChallengeSession,
  createChallenge, updateChallenge, deleteChallenge,
  listenChallenges, getAdminConfig, updateAdminConfig,
  deleteSession, getSessions, getCadetChallengeSessions,
  updateCadetChallengeSession, deleteCadetChallengeSession,
  grantRibbon, revokeRibbon, setInjuryStatus, updateSession,
  listenGroupChallenges, createGroupChallenge, updateGroupChallenge, deleteGroupChallenge,
  listenGroupChallengeMembers, inviteToGroupChallenge, forceAddToGroupChallenge, removeFromGroupChallenge,
  createEvent, updateEvent, deleteEvent, getEventsByMonth,
  listAccessKeys, createAccessKey, setAccessKeyActive, deleteAccessKey,
} from '../../firebase/firestoreService';
import { CATEGORY_LABELS } from '../../data/calendarEvents';
import CalendarImport from '../../calendarImport/CalendarImport';
import { BADGES } from '../../constants/badges';
import BadgeIcon from '../../components/BadgeIcon';
import { getCCPercentile } from '../../data/cadetChallengePercentiles';
import { prettyKey, KEY_MIN, KEY_MAX } from '../../firebase/access';
import { checkCadetChallengeBadges } from '../../utils/badgeEngine';
import { RIBBONS, RIBBON_ORDER } from '../../data/ribbons';

const ADMIN_SECTIONS = [
  { key: 'cadets',      title: 'Cadets',           icon: 'people-outline',     color: COLORS.primary,   desc: 'Edit profiles, injuries, roles and sessions', count: d => String(d.cadets.length) },
  { key: 'challenges',  title: 'Bonus challenges', icon: 'flash-outline',      color: COLORS.accent,    desc: 'Create and retire bonus challenges', count: d => String(d.challenges.length) },
  { key: 'group_goals', title: 'Group goals',      icon: 'flag-outline',       color: COLORS.secondary, desc: 'Shared targets, members and bonuses', count: d => String(d.groupChallenges.length) },
  { key: 'events',      title: 'Calendar events',  icon: 'calendar-outline',   color: COLORS.info,      desc: 'Update from a PDF, add and edit events' },
  { key: 'cc_scores',   title: 'Cadet Challenge',  icon: 'clipboard-outline',  color: COLORS.success,   desc: 'Enter seasonal test results' },
  { key: 'ribbons',     title: 'Ribbons',          icon: 'ribbon-outline',     color: COLORS.plank,     desc: 'Award ribbons to cadets' },
  { key: 'team',        title: 'Comp PT team',     icon: 'trophy-outline',     color: COLORS.compPT,    desc: 'Team roster and competitions' },
  { key: 'config',      title: 'App config',       icon: 'settings-outline',   color: COLORS.textDim,   desc: 'Battalion code and cadet export' },
];

export default function AdminScreen({ navigation }) {
  const { cadet } = useAuth();
  const [unlocked, setUnlocked] = useState(!!cadet?.isAdmin);
  const [activeTab,       setActiveTab]       = useState(null);
  const insets = useSafeAreaInsets();
  const [cadets,          setCadets]          = useState([]);
  const [challenges,      setChallenges]      = useState([]);
  const [groupChallenges, setGroupChallenges] = useState([]);
  const [loading,         setLoading]         = useState(false);
  const [selectedCadet, setSelectedCadet] = useState(null);
  const [adminConfig, setAdminConfig] = useState(null);

  // Auto-unlock if user is already marked admin
  useEffect(() => {
    if (cadet?.isAdmin) setUnlocked(true);
  }, [cadet]);

  useEffect(() => {
    if (!unlocked) return;
    loadData();
    const unsubChallenges = listenChallenges(setChallenges);
    const unsubGroup      = listenGroupChallenges(setGroupChallenges);
    return () => { unsubChallenges(); unsubGroup(); };
  }, [unlocked]);

  const activeSection = ADMIN_SECTIONS.find(x => x.key === activeTab);

  async function loadData() {
    setLoading(true);
    const [allCadets, config] = await Promise.all([getAllCadets(), getAdminConfig()]);
    setCadets(allCadets);
    setAdminConfig(config);
    setLoading(false);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <UIHeader
        title={activeSection ? activeSection.title : 'Admin'}
        subtitle={activeSection ? activeSection.desc : 'Staff tools'}
        onBack={() => (activeTab ? setActiveTab(null) : navigation.goBack())}
      />

      {!activeTab ? (
        <ScrollView contentContainerStyle={{ padding: SPACING.base, paddingBottom: SPACING.xxxl + insets.bottom }}>
          {ADMIN_SECTIONS.map(sec => (
            <ListRow
              key={sec.key}
              icon={sec.icon}
              iconColor={sec.color}
              title={sec.title}
              subtitle={sec.desc}
              right={sec.count ? sec.count({ cadets, challenges, groupChallenges }) : undefined}
              onPress={() => setActiveTab(sec.key)}
            />
          ))}
        </ScrollView>
      ) : loading ? (
        <View style={styles.center}><ActivityIndicator color={COLORS.primary} /></View>
      ) : (
        <>
          {activeTab === 'cadets' && (
            <CadetsTab
              cadets={cadets}
              onSelect={setSelectedCadet}
              onRefresh={loadData}
            />
          )}
          {activeTab === 'challenges' && (
            <ChallengesTab challenges={challenges} onRefresh={loadData} />
          )}
          {activeTab === 'group_goals' && (
            <GroupGoalsTab groupChallenges={groupChallenges} cadets={cadets} />
          )}
          {activeTab === 'events' && (
            <EventsTab />
          )}
          {activeTab === 'cc_scores' && (
            <CCScoresTab cadets={cadets} />
          )}
          {activeTab === 'ribbons' && (
            <RibbonsTab cadets={cadets} onRefresh={loadData} />
          )}
          {activeTab === 'team' && <CompetitionTab cadets={cadets} />}
          {activeTab === 'config' && (
            <ConfigTab config={adminConfig} cadets={cadets} onSave={async (newConfig) => {
              await updateAdminConfig(newConfig);
              setAdminConfig(newConfig);
              Alert.alert('Saved', 'Config updated.');
            }} />
          )}
        </>
      )}

      {selectedCadet && (
        <Modal visible animationType="slide" presentationStyle="pageSheet">
          <EditCadetModal
            cadet={selectedCadet}
            onClose={() => { setSelectedCadet(null); loadData(); }}
          />
        </Modal>
      )}
    </View>
  );
}

function CadetsTab({ cadets, onSelect, onRefresh }) {
  return (
    <FlatList
      data={cadets}
      keyExtractor={i => i.id}
      contentContainerStyle={{ padding: SPACING.base }}
      renderItem={({ item }) => (
        <TouchableOpacity style={styles.cadetRow} onPress={() => onSelect(item)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cadetName}>{item.fullName}</Text>
            <Text style={styles.cadetSub}>{item.jrotcRank} · {item.nickname} · Tier {item.tier || 1}</Text>
            <Text style={styles.cadetSub}>{item.gender} · Age {item.age} · {item.company || 'No company'}</Text>
          </View>
          <Text style={styles.cadetScore}>{item.lancerScore || 0}</Text>
        </TouchableOpacity>
      )}
      ListHeaderComponent={
        <Text style={styles.sectionTitle}>{cadets.length} CADETS IN BATTALION</Text>
      }
    />
  );
}

function EditCadetModal({ cadet, onClose }) {
  const [data, setData] = useState({ ...cadet });
  const [saving, setSaving] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [tab, setTab] = useState('profile');

  useEffect(() => {
    getSessions(cadet.id, 20).then(setSessions);
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      await adminUpdateCadet(cadet.id, data);
      Alert.alert('Saved', 'Cadet profile updated.');
    } catch (e) {
      Alert.alert('Error', 'Could not save.');
    }
    setSaving(false);
  }

  function toggleBadge(badgeId) {
    const badges = data.badges || [];
    setData({
      ...data,
      badges: badges.includes(badgeId) ? badges.filter(b => b !== badgeId) : [...badges, badgeId],
    });
  }

  async function deleteSessionItem(sessionId) {
    Alert.alert('Delete Session', 'Delete this session permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteSession(cadet.id, sessionId);
          setSessions(prev => prev.filter(s => s.id !== sessionId));
        }
      }
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <View style={styles.modalHeader}>
        <TouchableOpacity onPress={onClose}><Text style={styles.modalCancel}>← Back</Text></TouchableOpacity>
        <Text style={styles.modalTitle}>{cadet.fullName}</Text>
        <TouchableOpacity onPress={handleSave} disabled={saving}>
          <Text style={styles.modalSave}>{saving ? '...' : 'Save'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabBar}>
        {['profile', 'badges', 'sessions'].map(t => (
          <TouchableOpacity key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ padding: SPACING.base }}>
        {tab === 'profile' && (
          <>
            {[
              { key: 'fullName', label: 'Full Name' },
              { key: 'nickname', label: 'Nickname' },
              { key: 'jrotcRank', label: 'JROTC Rank' },
              { key: 'company', label: 'Company' },
              { key: 'gender', label: 'Gender' },
            ].map(f => (
              <View key={f.key} style={{ marginBottom: SPACING.base }}>
                <Text style={styles.fieldLabel}>{f.label.toUpperCase()}</Text>
                <TextInput
                  style={styles.input}
                  value={String(data[f.key] || '')}
                  onChangeText={v => setData({ ...data, [f.key]: v })}
                />
              </View>
            ))}

            <Text style={styles.fieldLabel}>AGE</Text>
            <TextInput
              style={styles.input}
              value={String(data.age || '')}
              onChangeText={v => setData({ ...data, age: parseInt(v) || data.age })}
              keyboardType="numeric"
            />

            <Text style={styles.fieldLabel}>BATTALION STAFF</Text>
            <TouchableOpacity
              style={[styles.chip, data.badges?.includes('battalion_staff') && styles.chipActive]}
              onPress={() => toggleBadge('battalion_staff')}
            >
              <Text style={styles.chipText}>
                {data.badges?.includes('battalion_staff') ? '✓ Battalion Staff' : '+ Grant Battalion Staff'}
              </Text>
            </TouchableOpacity>

            <Text style={[styles.fieldLabel, { marginTop: SPACING.base }]}>COMP PT TEAM</Text>
            <TouchableOpacity
              style={[styles.chip, data.isCompPT && { backgroundColor: '#E8D80022', borderColor: COLORS.compPT }]}
              onPress={() => {
                const next = !data.isCompPT;
                const badges = data.badges || [];
                const hasBadge = badges.includes('comp_pt_team');
                const newBadges = next
                  ? (hasBadge ? badges : [...badges, 'comp_pt_team'])
                  : badges.filter(b => b !== 'comp_pt_team');
                setData({ ...data, isCompPT: next, badges: newBadges });
              }}
            >
              <Text style={[styles.chipText, data.isCompPT && { color: COLORS.compPT }]}>
                {data.isCompPT ? 'On Comp PT Team — tap to remove' : '+ Add to Comp PT Team'}
              </Text>
            </TouchableOpacity>

            <Text style={[styles.fieldLabel, { marginTop: SPACING.base }]}>INJURY STATUS</Text>
            <TouchableOpacity
              style={[styles.chip, data.injured && { backgroundColor: COLORS.danger + '33', borderColor: COLORS.danger }]}
              onPress={async () => {
                const newVal = !data.injured;
                setData({ ...data, injured: newVal });
                await setInjuryStatus(cadet.id, newVal);
                Alert.alert(newVal ? 'Injured' : 'Cleared', `${cadet.nickname} marked as ${newVal ? 'injured (hidden from leaderboard)' : 'cleared'}.`);
              }}
            >
              <Text style={[styles.chipText, data.injured && { color: COLORS.danger }]}>
                {data.injured ? 'INJURED — tap to clear' : '+ Mark as Injured'}
              </Text>
            </TouchableOpacity>
          </>
        )}

        {tab === 'badges' && (
          <View style={styles.badgeGrid}>
            {Object.values(BADGES).map(b => (
              <TouchableOpacity
                key={b.id}
                style={[styles.badgeTile, (data.badges || []).includes(b.id) && styles.badgeTileActive]}
                onPress={() => toggleBadge(b.id)}
              >
                <BadgeIcon badge={b} size={32} locked={!(data.badges || []).includes(b.id)} />
                <Text style={styles.badgeName}>{b.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {tab === 'sessions' && (
          <>
            <Text style={{ fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginBottom: SPACING.base, lineHeight: 16 }}>
              Tap a score to edit it. Changes update the session record only — Lancer Score recalculates on next login.
            </Text>
            {sessions.map(s => (
              <SessionEditRow key={s.id} session={s} cadetId={cadet.id} onDelete={() => deleteSessionItem(s.id)} />
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const DEFAULT_CHALLENGES = [
  { title: 'Iron Cadet', description: 'Log all 3 PT events in one day', bonusPoints: 150 },
  { title: 'Push-Up Pro', description: 'Score 80+ on a push-up session', bonusPoints: 100 },
  { title: 'Mile Warrior', description: 'Complete a mile run under 9:00', bonusPoints: 100 },
  { title: 'Plank Master', description: 'Hold a plank for 3 minutes', bonusPoints: 75 },
  { title: 'Daily PT', description: 'Log a PT session today', bonusPoints: 50 },
];

function ChallengesTab({ challenges, onRefresh }) {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [bonus, setBonus] = useState('50');

  async function handleCreate() {
    if (!title.trim()) return;
    try {
      await createChallenge({ title: title.trim(), description: desc.trim(), bonusPoints: parseInt(bonus) || 50 });
      setTitle(''); setDesc(''); setBonus('50');
    } catch (e) {
      Alert.alert('Error', `Could not post challenge: ${e.message}`);
    }
  }

  async function handleSeedDefaults() {
    Alert.alert('Seed Default Challenges', 'Create 5 default challenges?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Create', onPress: async () => {
          try {
            for (const c of DEFAULT_CHALLENGES) {
              await createChallenge(c);
            }
            Alert.alert('Done', '5 default challenges created.');
          } catch (e) {
            Alert.alert('Error', `Could not create challenges: ${e.message}`);
          }
        },
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: SPACING.base }}>
      <Text style={styles.sectionTitle}>CREATE CHALLENGE</Text>
      <TextInput style={styles.input} placeholder="Title" placeholderTextColor={COLORS.textDim}
        value={title} onChangeText={setTitle} />
      <TextInput style={[styles.input, { marginTop: SPACING.sm }]} placeholder="Description (optional)"
        placeholderTextColor={COLORS.textDim} value={desc} onChangeText={setDesc} />
      <TextInput style={[styles.input, { marginTop: SPACING.sm }]} placeholder="Bonus pts"
        placeholderTextColor={COLORS.textDim} value={bonus} onChangeText={setBonus} keyboardType="numeric" />
      <TouchableOpacity style={[styles.btn, { marginTop: SPACING.sm }]} onPress={handleCreate}>
        <Text style={styles.btnText}>+ POST CHALLENGE</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.btn, { marginTop: SPACING.sm, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }]}
        onPress={handleSeedDefaults}
      >
        <Text style={[styles.btnText, { color: COLORS.textMuted }]}>GENERATE DEFAULTS</Text>
      </TouchableOpacity>

      <Text style={[styles.sectionTitle, { marginTop: SPACING.xl }]}>ACTIVE CHALLENGES ({challenges.length})</Text>
      {challenges.length === 0 && (
        <Text style={{ fontFamily: FONTS.light, color: COLORS.textDim, fontSize: SIZES.sm, marginBottom: SPACING.base }}>
          No active challenges. Create one above or generate defaults.
        </Text>
      )}
      {challenges.map(c => (
        <View key={c.id} style={styles.challengeRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cadetName}>{c.title}</Text>
            <Text style={styles.cadetSub}>{c.description} · +{c.bonusPoints} pts</Text>
          </View>
          <TouchableOpacity onPress={() => deleteChallenge(c.id)}>
            <Text style={{ color: COLORS.danger, fontFamily: FONTS.heading }}>DEL</Text>
          </TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
}

// ─── Group Goals Tab ─────────────────────────────────────────────────────────

const GROUP_TYPES = [
  { value: 'pushup_reps',   label: 'Push-Up Reps'      },
  { value: 'plank_seconds', label: 'Plank Seconds Held' },
  { value: 'mile_run',      label: 'Miles Completed'    },
  { value: 'any_session',   label: 'Any PT Session'     },
];

function GroupGoalsTab({ groupChallenges, cadets }) {
  const [title,        setTitle]        = useState('');
  const [desc,         setDesc]         = useState('');
  const [target,       setTarget]       = useState('1000');
  const [type,         setType]         = useState('pushup_reps');
  const [bonusPoints,  setBonusPoints]  = useState('');
  const [editId,       setEditId]       = useState(null);
  const [forceAddingId, setForceAddingId] = useState(null); // challengeId currently being force-added
  // Member management
  const [expandedId,  setExpandedId]  = useState(null); // which goal's members panel is open
  const [members,     setMembers]     = useState({});   // { [challengeId]: [...memberDocs] }
  const [memberUnsubs, setMemberUnsubs] = useState({}); // { [challengeId]: unsubFn }

  function toggleMembersPanel(challengeId) {
    if (expandedId === challengeId) {
      // Collapse — unsubscribe
      setExpandedId(null);
      setMemberUnsubs(prev => {
        prev[challengeId]?.();
        const next = { ...prev };
        delete next[challengeId];
        return next;
      });
    } else {
      // Expand — subscribe
      setExpandedId(challengeId);
      const unsub = listenGroupChallengeMembers(challengeId, (docs) => {
        setMembers(prev => ({ ...prev, [challengeId]: docs }));
      });
      setMemberUnsubs(prev => {
        prev[expandedId]?.(); // unsubscribe previous if any
        return { ...prev, [challengeId]: unsub };
      });
    }
  }

  // Clean up member listeners on unmount
  useEffect(() => {
    return () => { Object.values(memberUnsubs).forEach(fn => fn?.()); };
  }, []);

  async function handleCreate() {
    if (!title.trim() || !target.trim()) return;
    const tgt = parseInt(target);
    if (isNaN(tgt) || tgt <= 0) { Alert.alert('Invalid Target', 'Enter a positive number.'); return; }
    const bonus = bonusPoints.trim() ? (parseInt(bonusPoints) || 0) : 0;
    try {
      if (editId) {
        await updateGroupChallenge(editId, { title: title.trim(), description: desc.trim(), target: tgt, type, bonusPoints: bonus });
        Alert.alert('Updated', 'Group goal updated.');
      } else {
        await createGroupChallenge({ title: title.trim(), description: desc.trim(), target: tgt, type, bonusPoints: bonus });
        Alert.alert('Created', 'Group goal created.');
      }
      setTitle(''); setDesc(''); setTarget('1000'); setType('pushup_reps'); setBonusPoints(''); setEditId(null);
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleDelete(id) {
    Alert.alert('Delete', 'Delete this group goal? Member history is NOT deleted.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await deleteGroupChallenge(id); } },
    ]);
  }

  async function handleToggle(id, currentActive) {
    await updateGroupChallenge(id, { active: !currentActive });
  }

  function loadForEdit(c) {
    setEditId(c.id);
    setTitle(c.title || '');
    setDesc(c.description || '');
    setTarget(String(c.target || 1000));
    setType(c.type || 'pushup_reps');
    setBonusPoints(c.bonusPoints ? String(c.bonusPoints) : '');
  }

  async function handleInvite(challenge, cadetObj) {
    try {
      await inviteToGroupChallenge(challenge.id, challenge.title, cadetObj.id, cadetObj.nickname || cadetObj.fullName);
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleForceAdd(challenge, cadetObj) {
    try {
      await forceAddToGroupChallenge(challenge.id, cadetObj.id, cadetObj.nickname || cadetObj.fullName);
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleForceAddAll(challenge, goalMembers) {
    const uninvited = cadets.filter(cd => !goalMembers.find(m => m.uid === cd.id));
    if (uninvited.length === 0) { Alert.alert('All Added', 'Every cadet is already a member.'); return; }
    Alert.alert(
      'Force Add All',
      `Add all ${uninvited.length} remaining cadet${uninvited.length > 1 ? 's' : ''} directly as active members? They will contribute immediately without needing to accept an invite.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Add ${uninvited.length}`,
          onPress: async () => {
            setForceAddingId(challenge.id);
            try {
              for (const cd of uninvited) {
                await forceAddToGroupChallenge(challenge.id, cd.id, cd.nickname || cd.fullName);
              }
              Alert.alert('Done', `${uninvited.length} cadet${uninvited.length > 1 ? 's' : ''} added.`);
            } catch (e) {
              Alert.alert('Error', e.message);
            }
            setForceAddingId(null);
          },
        },
      ]
    );
  }

  async function handleRemoveMember(challengeId, uid, nickname) {
    Alert.alert('Remove Member', `Remove ${nickname} from this goal?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive',
        onPress: async () => {
          try { await removeFromGroupChallenge(challengeId, uid); }
          catch (e) { Alert.alert('Error', e.message); }
        },
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: SPACING.base }}>
      {editId && (
        <View style={{ backgroundColor: COLORS.primary + '22', borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.primary, padding: SPACING.sm, marginBottom: SPACING.base }}>
          <Text style={{ fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.primary, letterSpacing: 1 }}>EDITING GOAL</Text>
        </View>
      )}

      <Text style={styles.sectionTitle}>{editId ? 'EDIT GOAL' : 'CREATE GROUP GOAL'}</Text>

      <TextInput style={styles.input} placeholder="Title (e.g. 10,000 Push-Ups Together)" placeholderTextColor={COLORS.textDim} value={title} onChangeText={setTitle} />
      <TextInput style={[styles.input, { marginTop: SPACING.sm }]} placeholder="Description (optional)" placeholderTextColor={COLORS.textDim} value={desc} onChangeText={setDesc} />
      <TextInput style={[styles.input, { marginTop: SPACING.sm }]} placeholder="Target amount" placeholderTextColor={COLORS.textDim} value={target} onChangeText={setTarget} keyboardType="numeric" />
      <TextInput style={[styles.input, { marginTop: SPACING.sm }]} placeholder="Completion bonus pts (optional, e.g. 100)" placeholderTextColor={COLORS.textDim} value={bonusPoints} onChangeText={setBonusPoints} keyboardType="numeric" />

      <Text style={[styles.fieldLabel, { marginTop: SPACING.base }]}>TYPE</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginBottom: SPACING.base }}>
        {GROUP_TYPES.map(t => (
          <TouchableOpacity key={t.value} style={[styles.chip, type === t.value && styles.chipActive]} onPress={() => setType(t.value)}>
            <Text style={[styles.chipText, type === t.value && { color: COLORS.text }]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={[styles.btn, { marginBottom: SPACING.sm }]} onPress={handleCreate}>
        <Text style={styles.btnText}>{editId ? 'UPDATE GOAL' : '+ CREATE GOAL'}</Text>
      </TouchableOpacity>
      {editId && (
        <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }]} onPress={() => { setEditId(null); setTitle(''); setDesc(''); setTarget('1000'); setType('pushup_reps'); setBonusPoints(''); }}>
          <Text style={[styles.btnText, { color: COLORS.textMuted }]}>CANCEL EDIT</Text>
        </TouchableOpacity>
      )}

      <Text style={[styles.sectionTitle, { marginTop: SPACING.xl }]}>ACTIVE GOALS ({groupChallenges.length})</Text>
      {groupChallenges.length === 0 && (
        <Text style={{ fontFamily: FONTS.light, color: COLORS.textDim, fontSize: SIZES.sm }}>No group goals. Create one above.</Text>
      )}
      {groupChallenges.map(c => {
        const pct          = Math.min(100, Math.round(((c.current || 0) / (c.target || 1)) * 100));
        const isExpanded   = expandedId === c.id;
        const goalMembers  = members[c.id] || [];
        const activeCount  = goalMembers.filter(m => m.status === 'active').length;
        const pendingCount = goalMembers.filter(m => m.status === 'invited').length;

        return (
          <View key={c.id} style={[styles.challengeRow, { flexDirection: 'column', alignItems: 'stretch' }]}>
            {/* ── Goal header row ─────────────────────────────────── */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cadetName}>{c.title}</Text>
                <Text style={styles.cadetSub}>
                  {GROUP_TYPES.find(t => t.value === c.type)?.label || c.type}
                  {' · '}{(c.current || 0).toLocaleString()} / {(c.target || 0).toLocaleString()} ({pct}%)
                  {c.bonusPoints > 0 ? `  ·  +${c.bonusPoints} pts on complete` : ''}
                  {isExpanded && activeCount > 0 ? `  ·  ${activeCount} active` : ''}
                  {isExpanded && pendingCount > 0 ? `, ${pendingCount} pending` : ''}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: SPACING.sm, alignItems: 'center' }}>
                <TouchableOpacity onPress={() => handleToggle(c.id, c.active !== false)}>
                  <Text style={{ color: c.active !== false ? COLORS.success : COLORS.textDim, fontFamily: FONTS.heading, fontSize: SIZES.xs }}>
                    {c.active !== false ? 'ON' : 'OFF'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => loadForEdit(c)}>
                  <Text style={{ color: COLORS.primary, fontFamily: FONTS.heading, fontSize: SIZES.xs }}>EDIT</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(c.id)}>
                  <Text style={{ color: COLORS.danger, fontFamily: FONTS.heading, fontSize: SIZES.xs }}>DEL</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => toggleMembersPanel(c.id)}>
                  <Text style={{ color: COLORS.secondary, fontFamily: FONTS.heading, fontSize: SIZES.xs }}>
                    {isExpanded ? 'HIDE ▲' : 'MEMBERS ▼'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* ── Members panel (expanded) ─────────────────────────── */}
            {isExpanded && (
              <View style={{ marginTop: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: SPACING.md }}>
                {/* Force-add all */}
                <View style={{ flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md }}>
                  <TouchableOpacity
                    style={[styles.btn, { flex: 1, paddingVertical: SPACING.sm, backgroundColor: COLORS.secondary + '22', borderWidth: 1, borderColor: COLORS.secondary }, forceAddingId === c.id && { opacity: 0.5 }]}
                    onPress={() => handleForceAddAll(c, goalMembers)}
                    disabled={forceAddingId === c.id}
                  >
                    <Text style={[styles.btnText, { color: COLORS.secondary, fontSize: SIZES.xs }]}>
                      {forceAddingId === c.id ? 'ADDING...' : 'FORCE ADD ALL'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Per-cadet invite / force-add */}
                <Text style={[styles.fieldLabel, { marginBottom: SPACING.xs }]}>ADD / INVITE INDIVIDUAL</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: SPACING.md }}>
                  {cadets
                    .filter(cd => !goalMembers.find(m => m.uid === cd.id))
                    .map(cd => (
                      <View key={cd.id} style={{ marginRight: SPACING.sm, alignItems: 'center', gap: 4 }}>
                        <TouchableOpacity
                          style={[styles.chip, { backgroundColor: COLORS.secondary + '22', borderColor: COLORS.secondary }]}
                          onPress={() => handleForceAdd(c, cd)}
                        >
                          <Text style={[styles.chipText, { color: COLORS.secondary }]}>{cd.nickname || cd.fullName}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.chip}
                          onPress={() => handleInvite(c, cd)}
                        >
                          <Text style={styles.chipText}>Invite</Text>
                        </TouchableOpacity>
                      </View>
                    ))
                  }
                  {cadets.filter(cd => !goalMembers.find(m => m.uid === cd.id)).length === 0 && (
                    <Text style={{ fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim }}>All cadets already added.</Text>
                  )}
                </ScrollView>

                {/* Member list */}
                {goalMembers.length === 0 ? (
                  <Text style={{ fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginBottom: SPACING.sm }}>
                    No members yet — invite cadets above.
                  </Text>
                ) : (
                  goalMembers.map(m => (
                    <View key={m.uid} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: SPACING.xs, borderBottomWidth: 1, borderBottomColor: COLORS.border + '55' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.text }}>{m.nickname || m.uid}</Text>
                        <Text style={{ fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim }}>
                          Total: {(m.total || 0).toLocaleString()}
                        </Text>
                      </View>
                      <View style={{
                        paddingHorizontal: SPACING.sm, paddingVertical: 3,
                        borderRadius: RADIUS.round, borderWidth: 1,
                        borderColor: m.status === 'active' ? COLORS.success : COLORS.warning,
                        backgroundColor: (m.status === 'active' ? COLORS.success : COLORS.warning) + '22',
                        marginRight: SPACING.sm,
                      }}>
                        <Text style={{
                          fontFamily: FONTS.heading, fontSize: 12,
                          color: m.status === 'active' ? COLORS.success : COLORS.warning,
                          letterSpacing: 1,
                        }}>
                          {m.status === 'active' ? 'ACTIVE' : 'PENDING'}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={() => handleRemoveMember(c.id, m.uid, m.nickname || m.uid)}>
                        <Text style={{ color: COLORS.danger, fontFamily: FONTS.heading, fontSize: SIZES.xs }}>REMOVE</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

// ─── Events Tab ──────────────────────────────────────────────────────────────

const EVENT_CATEGORIES = Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }));

function EventsTab() {
  const now = new Date();
  const [viewYear,  setViewYear]  = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth() + 1);
  const [events,    setEvents]    = useState([]);
  const [loading,   setLoading]   = useState(false);
  // Manual create/edit
  const [title,    setTitle]    = useState('');
  const [date,     setDate]     = useState('');
  const [category, setCategory] = useState('event');
  const [desc,     setDesc]     = useState('');
  const [editId,   setEditId]   = useState(null);
  const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  useEffect(() => { loadEvents(); }, [viewYear, viewMonth]);

  async function loadEvents() {
    setLoading(true);
    try { setEvents(await getEventsByMonth(viewYear, viewMonth)); }
    catch (_) { setEvents([]); }
    setLoading(false);
  }

  // ── Manual create/edit ───────────────────────────────────────────────────────
  async function handleCreate() {
    if (!title.trim() || !date.trim()) { Alert.alert('Required', 'Title and date are required.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) { Alert.alert('Format', 'Date must be YYYY-MM-DD.'); return; }
    try {
      if (editId) {
        await updateEvent(editId, { title: title.trim(), date: date.trim(), category, description: desc.trim() });
        Alert.alert('Updated', 'Event updated.');
      } else {
        await createEvent({ title: title.trim(), date: date.trim(), category, description: desc.trim() });
        Alert.alert('Created', 'Event created.');
      }
      setTitle(''); setDate(''); setCategory('event'); setDesc(''); setEditId(null);
      loadEvents();
    } catch (e) { Alert.alert('Error', e.message); }
  }

  async function handleDelete(id) {
    Alert.alert('Delete Event', 'Delete this event permanently?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await deleteEvent(id); loadEvents(); } },
    ]);
  }

  function loadForEdit(ev) {
    setEditId(ev.id); setTitle(ev.title || ''); setDate(ev.date || '');
    setCategory(ev.category || 'event'); setDesc(ev.description || '');
  }

  function prevMonth() {
    if (viewMonth === 1) { setViewYear(y => y - 1); setViewMonth(12); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 12) { setViewYear(y => y + 1); setViewMonth(1); }
    else setViewMonth(m => m + 1);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: SPACING.base }}>

      <CalendarImport onPublished={loadEvents} />

      {/* ── Manual create / edit ────────────────────────────────────────────── */}
      {editId && (
        <View style={{ backgroundColor: COLORS.primary + '22', borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.primary, padding: SPACING.sm, marginBottom: SPACING.base }}>
          <Text style={{ fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.primary, letterSpacing: 1 }}>EDITING EVENT</Text>
        </View>
      )}
      <Text style={styles.sectionTitle}>{editId ? 'EDIT EVENT' : 'CREATE EVENT MANUALLY'}</Text>
      <TextInput style={styles.input} placeholder="Title" placeholderTextColor={COLORS.textDim} value={title} onChangeText={setTitle} />
      <TextInput style={[styles.input, { marginTop: SPACING.sm }]} placeholder="Date (YYYY-MM-DD)" placeholderTextColor={COLORS.textDim} value={date} onChangeText={setDate} />
      <TextInput style={[styles.input, { marginTop: SPACING.sm }]} placeholder="Description (optional)" placeholderTextColor={COLORS.textDim} value={desc} onChangeText={setDesc} />

      <Text style={[styles.fieldLabel, { marginTop: SPACING.base }]}>CATEGORY</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: SPACING.base }}>
        {EVENT_CATEGORIES.map(c => (
          <TouchableOpacity key={c.value} style={[styles.chip, { marginRight: SPACING.sm }, category === c.value && styles.chipActive]} onPress={() => setCategory(c.value)}>
            <Text style={[styles.chipText, category === c.value && { color: COLORS.text }]}>{c.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <TouchableOpacity style={[styles.btn, { marginBottom: SPACING.sm }]} onPress={handleCreate}>
        <Text style={styles.btnText}>{editId ? 'UPDATE EVENT' : '+ CREATE EVENT'}</Text>
      </TouchableOpacity>
      {editId && (
        <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, marginBottom: SPACING.base }]}
          onPress={() => { setEditId(null); setTitle(''); setDate(''); setCategory('event'); setDesc(''); }}>
          <Text style={[styles.btnText, { color: COLORS.textMuted }]}>CANCEL EDIT</Text>
        </TouchableOpacity>
      )}

      {/* ── Month browser ───────────────────────────────────────────────────── */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.xl, marginBottom: SPACING.sm }}>
        <TouchableOpacity onPress={prevMonth}><Text style={{ color: COLORS.primary, fontFamily: FONTS.heading }}>◀</Text></TouchableOpacity>
        <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>{MONTH_NAMES[viewMonth - 1].toUpperCase()} {viewYear}</Text>
        <TouchableOpacity onPress={nextMonth}><Text style={{ color: COLORS.primary, fontFamily: FONTS.heading }}>▶</Text></TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: SPACING.base }} />
      ) : events.length === 0 ? (
        <Text style={{ fontFamily: FONTS.light, color: COLORS.textDim, fontSize: SIZES.sm }}>No events this month.</Text>
      ) : (
        events.map(ev => (
          <View key={ev.id} style={styles.challengeRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cadetName}>{ev.title}</Text>
              <Text style={styles.cadetSub}>{ev.date} · {CATEGORY_LABELS[ev.category] || ev.category}</Text>
              {!!ev.description && <Text style={[styles.cadetSub, { fontStyle: 'italic' }]}>{ev.description}</Text>}
            </View>
            <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
              <TouchableOpacity onPress={() => loadForEdit(ev)}>
                <Text style={{ color: COLORS.primary, fontFamily: FONTS.heading, fontSize: SIZES.xs }}>EDIT</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleDelete(ev.id)}>
                <Text style={{ color: COLORS.danger, fontFamily: FONTS.heading, fontSize: SIZES.xs }}>DEL</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

// All CC score keys that can be entered
const CC_ALL_FIELDS = [
  { key: 'curlUps',         label: 'Curl-Ups',              placeholder: 'reps',            section: 'ABDOMINAL' },
  { key: 'partialCurlUps',  label: 'Partial Curl-Ups',      placeholder: 'reps',            section: null },
  { key: 'shuttleRun',      label: 'Shuttle Run',            placeholder: 'sec (e.g. 9.5)', section: 'SHUTTLE RUN' },
  { key: 'vSitReach',       label: 'V-Sit Reach',           placeholder: 'inches',          section: 'FLEXIBILITY' },
  { key: 'sitReach',        label: 'Sit & Reach',           placeholder: 'cm',              section: null },
  { key: 'mileRun',         label: 'Mile Run/Walk',         placeholder: 'seconds (e.g. 480 = 8:00)', section: 'MILE RUN' },
  { key: 'pullUps',         label: 'Pull-Ups',              placeholder: 'reps',            section: 'UPPER BODY' },
  { key: 'rtAnglePushUps',  label: 'Rt Angle Push-Ups',     placeholder: 'reps',            section: null },
  { key: 'flexedArmHang',   label: 'Flexed-Arm Hang',       placeholder: 'seconds',         section: null },
];

function CCScoresTab({ cadets }) {
  const [selectedCadet, setSelectedCadet] = useState(null);
  const [scores, setScores] = useState({});
  const [season, setSeason] = useState('Fall');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [saving, setSaving] = useState(false);
  const [existingSessions, setExistingSessions] = useState([]);
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [loadingSessions, setLoadingSessions] = useState(false);

  useEffect(() => {
    if (selectedCadet) loadCCSessions();
  }, [selectedCadet?.id]);

  async function loadCCSessions() {
    setLoadingSessions(true);
    const sessions = await getCadetChallengeSessions(selectedCadet.id);
    setExistingSessions(sessions);
    setLoadingSessions(false);
  }

  function clearForm() {
    setScores({});
    setEditingSessionId(null);
    setSeason('Fall');
    setYear(String(new Date().getFullYear()));
  }

  function loadSessionForEdit(session) {
    setEditingSessionId(session.id);
    setSeason(session.season || 'Fall');
    setYear(String(session.year || new Date().getFullYear()));
    const newScores = {};
    CC_ALL_FIELDS.forEach(({ key }) => {
      if (session[key] !== undefined && session[key] !== null) {
        newScores[key] = String(session[key]);
      }
    });
    setScores(newScores);
  }

  async function handleSave() {
    if (!selectedCadet) return;
    setSaving(true);
    try {
      const age = selectedCadet.age || 16;
      const gender = selectedCadet.gender || 'Male';
      const sessionData = { season, year: parseInt(year) || new Date().getFullYear(), ageAtTest: age };
      CC_ALL_FIELDS.forEach(({ key }) => {
        const raw = scores[key];
        if (raw && raw.trim() !== '') {
          sessionData[key] = parseFloat(raw);
          sessionData[`${key}Percentile`] = getCCPercentile(key, parseFloat(raw), age, gender);
        }
      });
      if (editingSessionId) {
        await updateCadetChallengeSession(selectedCadet.id, editingSessionId, sessionData);
        Alert.alert('Updated', `CC scores updated for ${selectedCadet.nickname}.`);
      } else {
        await saveCadetChallengeSession(selectedCadet.id, sessionData);
        Alert.alert('Saved', `CC scores saved for ${selectedCadet.nickname}.`);
      }
      // Auto-grant any CC badges earned (athletic ribbon, fitness ribbon, etc.)
      try {
        const freshSessions = await getCadetChallengeSessions(selectedCadet.id);
        const newBadges = checkCadetChallengeBadges(selectedCadet, freshSessions);
        if (newBadges.length > 0) {
          const merged = [...new Set([...(selectedCadet.badges || []), ...newBadges])];
          await adminUpdateCadet(selectedCadet.id, { badges: merged });
        }
      } catch (_) {}
      clearForm();
      loadCCSessions();
    } catch (e) {
      Alert.alert('Error', `Could not save: ${e.message}`);
    }
    setSaving(false);
  }

  async function handleDelete(sessionId) {
    Alert.alert('Delete Session', 'Delete this CC session permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await deleteCadetChallengeSession(selectedCadet.id, sessionId);
          if (editingSessionId === sessionId) clearForm();
          loadCCSessions();
        },
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: SPACING.base }}>
      {editingSessionId && (
        <View style={{ backgroundColor: COLORS.primary + '22', borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.primary, padding: SPACING.sm, marginBottom: SPACING.base }}>
          <Text style={{ fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.primary, letterSpacing: 1 }}>
            EDITING SESSION — {season} {year}
          </Text>
        </View>
      )}

      <Text style={styles.sectionTitle}>
        {editingSessionId ? 'EDIT CC SCORES' : 'ENTER CADET CHALLENGE SCORES'}
      </Text>

      <Text style={styles.fieldLabel}>SELECT CADET</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: SPACING.base }}>
        {cadets.map(c => (
          <TouchableOpacity
            key={c.id}
            style={[styles.chip, { marginRight: SPACING.sm }, selectedCadet?.id === c.id && styles.chipActive]}
            onPress={() => { setSelectedCadet(c); clearForm(); }}
          >
            <Text style={[styles.chipText, selectedCadet?.id === c.id && { color: COLORS.text }]}>
              {c.nickname}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Season + Year */}
      <View style={[styles.row, { alignItems: 'flex-start', gap: SPACING.base }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>SEASON</Text>
          <View style={styles.row}>
            {['Fall', 'Spring'].map(s => (
              <TouchableOpacity key={s} style={[styles.chip, season === s && styles.chipActive, { marginRight: SPACING.sm }]}
                onPress={() => setSeason(s)}>
                <Text style={[styles.chipText, season === s && { color: COLORS.text }]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <View style={{ width: 90 }}>
          <Text style={styles.fieldLabel}>YEAR</Text>
          <TextInput style={styles.input} value={year} onChangeText={setYear} keyboardType="numeric" maxLength={4} />
        </View>
      </View>

      {/* All score fields — fill whichever apply, leave others blank */}
      {CC_ALL_FIELDS.map(({ key, label, placeholder, section }) => (
        <View key={key} style={{ marginTop: section ? SPACING.base : SPACING.xs }}>
          {section && <Text style={[styles.fieldLabel, { marginTop: SPACING.xs }]}>{section}</Text>}
          <Text style={{ fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginBottom: 3 }}>
            {label} {scores[key] ? '' : '(leave blank if N/A)'}
          </Text>
          <TextInput
            style={[styles.input, scores[key] ? { borderColor: COLORS.primary } : {}]}
            placeholder={placeholder}
            placeholderTextColor={COLORS.textDim}
            value={scores[key] || ''}
            onChangeText={v => setScores(p => ({ ...p, [key]: v }))}
            keyboardType="decimal-pad"
          />
        </View>
      ))}

      <TouchableOpacity
        style={[styles.btn, { marginTop: SPACING.xl }, (!selectedCadet || saving) && { opacity: 0.5 }]}
        onPress={handleSave} disabled={!selectedCadet || saving}
      >
        <Text style={styles.btnText}>{saving ? 'SAVING...' : editingSessionId ? 'UPDATE SCORES' : 'SAVE SCORES'}</Text>
      </TouchableOpacity>
      {editingSessionId && (
        <TouchableOpacity
          style={[styles.btn, { marginTop: SPACING.sm, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }]}
          onPress={clearForm}
        >
          <Text style={[styles.btnText, { color: COLORS.textMuted }]}>CANCEL EDIT</Text>
        </TouchableOpacity>
      )}

      {/* Existing sessions for selected cadet */}
      {selectedCadet && (
        <>
          <Text style={[styles.sectionTitle, { marginTop: SPACING.xl }]}>
            {(selectedCadet.nickname || 'CADET').toUpperCase()}'S CC HISTORY
          </Text>
          {loadingSessions ? (
            <ActivityIndicator color={COLORS.primary} />
          ) : existingSessions.length === 0 ? (
            <Text style={{ fontFamily: FONTS.light, color: COLORS.textDim, fontSize: SIZES.sm }}>No sessions yet.</Text>
          ) : (
            existingSessions.map(s => {
              const date = s.createdAt?.toDate?.()?.toLocaleDateString?.() || '';
              return (
                <View key={s.id} style={[styles.sessionAdminRow, editingSessionId === s.id && { borderColor: COLORS.primary }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cadetName}>{s.season || '?'} {s.year || ''}</Text>
                    <Text style={styles.cadetSub}>{date}</Text>
                  </View>
                  <TouchableOpacity onPress={() => loadSessionForEdit(s)} style={{ marginRight: SPACING.base }}>
                    <Text style={{ color: COLORS.primary, fontFamily: FONTS.heading, fontSize: SIZES.sm }}>EDIT</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDelete(s.id)}>
                    <Text style={{ color: COLORS.danger, fontFamily: FONTS.heading, fontSize: SIZES.sm }}>DEL</Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </>
      )}
    </ScrollView>
  );
}

function SessionEditRow({ session, cadetId, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [scoreInput, setScoreInput] = useState(String(session.score || 0));
  const [saving, setSaving] = useState(false);

  const typeLabels = { pushup: 'Push-ups', plank: 'Plank', mile: 'Mile' };
  const date = session.createdAt?.toDate?.()?.toLocaleDateString?.() || '';

  async function handleSave() {
    const newScore = parseInt(scoreInput);
    if (isNaN(newScore) || newScore < 0) return;
    setSaving(true);
    try {
      await updateSession(cadetId, session.id, { score: newScore });
      session.score = newScore;
      setEditing(false);
    } catch (e) {
      Alert.alert('Error', 'Could not update session.');
    }
    setSaving(false);
  }

  return (
    <View style={styles.sessionAdminRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.cadetName}>{typeLabels[session.type] || session.type} — {date}</Text>
        {editing ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: 4 }}>
            <TextInput
              style={[styles.input, { flex: 1, paddingVertical: 4 }]}
              value={scoreInput}
              onChangeText={setScoreInput}
              keyboardType="numeric"
              autoFocus
            />
            <TouchableOpacity onPress={handleSave} disabled={saving}>
              <Text style={{ color: COLORS.primary, fontFamily: FONTS.heading, fontSize: SIZES.sm }}>
                {saving ? '...' : 'SAVE'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setEditing(false)}>
              <Text style={{ color: COLORS.textDim, fontFamily: FONTS.regular, fontSize: SIZES.sm }}>✕</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity onPress={() => { setScoreInput(String(session.score || 0)); setEditing(true); }}>
            <Text style={[styles.cadetSub, { color: COLORS.accent }]}>{session.score} pts — tap to edit</Text>
          </TouchableOpacity>
        )}
      </View>
      <TouchableOpacity onPress={onDelete}>
        <Text style={{ color: COLORS.danger, fontFamily: FONTS.heading, fontSize: SIZES.base }}>DEL</Text>
      </TouchableOpacity>
    </View>
  );
}

function RibbonsTab({ cadets, onRefresh }) {
  const [selectedCadet, setSelectedCadet] = useState(null);
  const [ribbonCounts, setRibbonCounts] = useState({});

  function selectCadet(c) {
    setSelectedCadet(c);
    setRibbonCounts(c.ribbons || {});
  }

  async function handleGrant(ribbonId) {
    if (!selectedCadet) return;
    try {
      await grantRibbon(selectedCadet.id, ribbonId);
      setRibbonCounts(prev => ({ ...prev, [ribbonId]: (prev[ribbonId] || 0) + 1 }));
    } catch (e) {
      Alert.alert('Error', `Could not grant ribbon: ${e.message}`);
    }
  }

  async function handleRevoke(ribbonId) {
    if (!selectedCadet) return;
    try {
      await revokeRibbon(selectedCadet.id, ribbonId);
      setRibbonCounts(prev => {
        const next = { ...prev };
        if ((next[ribbonId] || 0) > 1) next[ribbonId] -= 1;
        else delete next[ribbonId];
        return next;
      });
    } catch (e) {
      Alert.alert('Error', `Could not revoke ribbon: ${e.message}`);
    }
  }

  const allRibbons = RIBBON_ORDER.map(id => RIBBONS[id]).filter(Boolean);

  return (
    <ScrollView contentContainerStyle={{ padding: SPACING.base }}>
      <Text style={styles.sectionTitle}>SELECT CADET</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: SPACING.base }}>
        {cadets.map(c => (
          <TouchableOpacity
            key={c.id}
            style={[styles.chip, { marginRight: SPACING.sm }, selectedCadet?.id === c.id && styles.chipActive]}
            onPress={() => selectCadet(c)}
          >
            <Text style={[styles.chipText, selectedCadet?.id === c.id && { color: COLORS.text }]}>
              {c.nickname}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {!selectedCadet ? (
        <Text style={{ fontFamily: FONTS.light, color: COLORS.textDim, fontSize: SIZES.sm }}>
          Select a cadet to manage their ribbons.
        </Text>
      ) : (
        <>
          <Text style={styles.sectionTitle}>{(selectedCadet.nickname || 'CADET').toUpperCase()}'S RIBBONS</Text>
          {allRibbons.map(r => {
            const count = ribbonCounts[r.id] || 0;
            return (
              <View key={r.id} style={[styles.ribbonAdminRow, count > 0 && { borderColor: COLORS.primary }]}>
                <View style={styles.ribbonStripes}>
                  {r.colors.map((c, i) => (
                    <View key={i} style={[styles.ribbonStripe, { backgroundColor: c }]} />
                  ))}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cadetName}>{r.shortName}</Text>
                  <Text style={styles.cadetSub}>{r.code || 'Special'}</Text>
                </View>
                {count > 0 && (
                  <Text style={styles.ribbonCount}>×{count}</Text>
                )}
                <TouchableOpacity onPress={() => handleRevoke(r.id)} disabled={count === 0}
                  style={[styles.ribbonBtn, { opacity: count === 0 ? 0.3 : 1 }]}>
                  <Text style={styles.ribbonBtnText}>−</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleGrant(r.id)} style={[styles.ribbonBtn, { backgroundColor: COLORS.primary + '33' }]}>
                  <Text style={[styles.ribbonBtnText, { color: COLORS.primary }]}>+</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

// ─── Access keys: who can join ───────────────────────────────────────────────
function AccessKeysSection() {
  const [keys, setKeys] = useState(null);
  const [label, setLabel] = useState('');
  const [customKey, setCustomKey] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try { setKeys(await listAccessKeys()); }
    catch (e) { setKeys([]); Alert.alert('Could not load keys', e.message); }
  }
  useEffect(() => { load(); }, []);

  async function handleCreate() {
    setBusy(true);
    try {
      const key = prettyKey(await createAccessKey(label.trim(), customKey));
      setLabel('');
      setCustomKey('');
      await load();
      Alert.alert('New access key', `${key}\n\nShare it with the cadets who should join.`, [
        { text: 'Share', onPress: () => Share.share({ message: `Join ${BRAND.name} with access key: ${key}` }) },
        { text: 'OK' },
      ]);
    } catch (e) {
      Alert.alert('Could not make a key', e.code === 'key-invalid' || e.code === 'key-taken' ? e.message : `${e.message}${e.code ? ` (${e.code})` : ''}`);
    }
    finally { setBusy(false); }
  }

  function handleToggle(k) {
    const turnOff = k.active;
    Alert.alert(turnOff ? 'Turn key off?' : 'Turn key on?',
      turnOff ? `Nobody new can join with ${prettyKey(k.key)}. People who already joined keep access.` : `People can join with ${prettyKey(k.key)} again.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: turnOff ? 'Turn off' : 'Turn on', onPress: async () => {
          try { await setAccessKeyActive(k.key, !k.active); await load(); }
          catch (e) { Alert.alert('Could not change key', e.message); }
        } },
      ]);
  }

  function handleDelete(k) {
    Alert.alert('Delete key?', `${prettyKey(k.key)} will stop working for new people. People who already joined keep access.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteAccessKey(k.key); await load(); }
        catch (e) { Alert.alert('Could not delete key', e.message); }
      } },
    ]);
  }

  return (
    <View>
      <Text style={styles.sectionTitle}>ACCESS KEYS</Text>
      <Text style={styles.fieldLabel}>Cadets need an active key to join. Turning a key off stops new people joining with it.</Text>
      {keys === null ? <ActivityIndicator color={COLORS.accent} style={{ marginVertical: SPACING.base }} /> : null}
      {(keys || []).map(k => (
        <View key={k.key} style={{ backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.base, marginBottom: SPACING.sm }}>
          <Text selectable style={{ fontFamily: FONTS.heading, fontSize: SIZES.lg, color: k.active ? COLORS.text : COLORS.textDim, letterSpacing: 2 }}>{prettyKey(k.key)}</Text>
          <Text style={{ fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted, marginTop: 2 }}>
            {(k.label ? k.label + ' · ' : '') + (k.active ? 'On' : 'Off')}
          </Text>
          <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm }}>
            <TouchableOpacity onPress={() => Share.share({ message: `Join ${BRAND.name} with access key: ${prettyKey(k.key)}` })}>
              <Text style={{ fontFamily: FONTS.subheading, color: COLORS.accent }}>SHARE</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleToggle(k)}>
              <Text style={{ fontFamily: FONTS.subheading, color: COLORS.textMuted }}>{k.active ? 'TURN OFF' : 'TURN ON'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleDelete(k)}>
              <Text style={{ fontFamily: FONTS.subheading, color: COLORS.danger || '#E5484D' }}>DELETE</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
      <Text style={[styles.fieldLabel, { marginTop: SPACING.base }]}>CHOOSE THE KEY (OPTIONAL)</Text>
      <TextInput style={styles.input} value={customKey} onChangeText={t => setCustomKey(t.toUpperCase())}
        placeholder="Leave empty for a random key" placeholderTextColor={COLORS.textDim}
        autoCapitalize="characters" autoCorrect={false} maxLength={40} />
      <Text style={[styles.fieldLabel, { marginTop: 4 }]}>{`${KEY_MIN} to ${KEY_MAX} letters or numbers. Spaces and dashes are ignored. Pick something hard to guess: anyone with the key can join.`}</Text>
      <Text style={[styles.fieldLabel, { marginTop: SPACING.base }]}>LABEL FOR A NEW KEY (OPTIONAL)</Text>
      <TextInput style={styles.input} value={label} onChangeText={setLabel} placeholder="e.g. Spring cadets"
        placeholderTextColor={COLORS.textDim} maxLength={60} />
      <TouchableOpacity style={[styles.btn, { marginTop: SPACING.sm }, busy && { opacity: 0.6 }]} onPress={handleCreate} disabled={busy}>
        <Text style={styles.btnText}>MAKE NEW KEY</Text>
      </TouchableOpacity>
    </View>
  );
}

function ConfigTab({ config, onSave, cadets }) {

  function handleExportCSV() {
    if (!cadets || cadets.length === 0) {
      Alert.alert('No Data', 'No cadets to export.');
      return;
    }
    const header = 'Name,Nickname,Rank,Company,Gender,Age,Tier,LancerScore,PushupScore,PlankScore,MileScore,Badges';
    const rows = cadets.map(c => [
      `"${c.fullName || ''}"`,
      `"${c.nickname || ''}"`,
      `"${c.jrotcRank || ''}"`,
      `"${c.company || ''}"`,
      c.gender || '',
      c.age || '',
      c.tier || 1,
      c.lancerScore || 0,
      c.bestPushupScore || 0,
      c.bestPlankScore || 0,
      c.bestMileScore || 0,
      `"${(c.badges || []).join('; ')}"`,
    ].join(','));
    const csv = [header, ...rows].join('\n');
    Share.share({ message: csv, title: `${BRAND.name} - Cadet Export` });
  }

  return (
    <ScrollView contentContainerStyle={{ padding: SPACING.base }}>
      <AccessKeysSection />

      <Text style={[styles.sectionTitle, { marginTop: SPACING.xl }]}>DATA EXPORT</Text>
      <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }]} onPress={handleExportCSV}>
        <Text style={[styles.btnText, { color: COLORS.textMuted }]}>EXPORT CADETS AS CSV</Text>
      </TouchableOpacity>

    </ScrollView>
  );
}

// ─── Competition Team Builder ────────────────────────────────────────────────
function CompetitionTab({ cadets }) {
  const [split, setSplit] = useState('3M2F');

  const SPLITS = [
    { key: '3M2F', label: '3M + 2F' },
    { key: '2M3F', label: '2M + 3F' },
    { key: '5M',   label: '5 Male'  },
    { key: '5F',   label: '5 Female'},
  ];

  function eventTotal(c) {
    return (c.bestPushupScore || 0) + (c.bestPlankScore || 0) + (c.bestMileScore || 0);
  }
  function hasAllEvents(c) {
    return (c.bestPushupScore || 0) > 0 && (c.bestPlankScore || 0) > 0 && (c.bestMileScore || 0) > 0;
  }

  const males   = cadets.filter(c => c.gender === 'Male'   && hasAllEvents(c)).sort((a, b) => eventTotal(b) - eventTotal(a));
  const females = cadets.filter(c => c.gender === 'Female' && hasAllEvents(c)).sort((a, b) => eventTotal(b) - eventTotal(a));

  const mCount = split === '3M2F' ? 3 : split === '2M3F' ? 2 : split === '5M' ? 5 : 0;
  const fCount = split === '3M2F' ? 2 : split === '2M3F' ? 3 : split === '5F' ? 5 : 0;

  const team = [...males.slice(0, mCount), ...females.slice(0, fCount)];
  const teamTotal = team.reduce((sum, c) => sum + eventTotal(c), 0);
  const teamAvg   = team.length > 0 ? Math.round(teamTotal / team.length) : 0;

  const mAlts = males.slice(mCount, mCount + 2);
  const fAlts = females.slice(fCount, fCount + 2);

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: SPACING.base, paddingBottom: 60 }}>
      <Text style={styles.sectionTitle}>GENDER SPLIT</Text>
      <View style={{ flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.base }}>
        {SPLITS.map(s => (
          <TouchableOpacity
            key={s.key}
            style={[styles.compSplitBtn, split === s.key && styles.compSplitBtnActive]}
            onPress={() => setSplit(s.key)}
          >
            <Text style={[styles.compSplitText, split === s.key && { color: COLORS.text }]}>{s.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Team total banner */}
      <View style={styles.compTotalCard}>
        <Text style={styles.compTotalScore}>{teamTotal}</Text>
        <Text style={styles.compTotalLabel}>TEAM TOTAL PTS</Text>
        <Text style={styles.compTotalSub}>avg {teamAvg} pts/cadet · {team.length} selected</Text>
      </View>

      {/* Selected roster */}
      {team.length === 0 && (
        <Text style={{ fontFamily: FONTS.regular, color: COLORS.textDim, textAlign: 'center', padding: SPACING.xl }}>
          No cadets with all 3 events completed.
        </Text>
      )}
      {team.map((c, i) => (
        <View key={c.id} style={styles.compRow}>
          <View style={styles.compRankBadge}>
            <Text style={styles.compRankText}>#{i + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.compName}>{c.fullName}</Text>
            <Text style={styles.compMeta}>{c.gender} · {c.jrotcRank || 'CDT'}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.compEventTotal}>{eventTotal(c)} pts</Text>
            <Text style={styles.compEventBreak}>
              Push {c.bestPushupScore || 0} · Plank {c.bestPlankScore || 0} · Mile {c.bestMileScore || 0}
            </Text>
          </View>
        </View>
      ))}

      {/* Alternates */}
      {(mAlts.length > 0 || fAlts.length > 0) && (
        <>
          <Text style={[styles.sectionTitle, { marginTop: SPACING.lg }]}>ALTERNATES</Text>
          {mAlts.map((c, i) => (
            <View key={c.id + '_ma'} style={[styles.compRow, { opacity: 0.55 }]}>
              <View style={[styles.compRankBadge, { backgroundColor: COLORS.border }]}>
                <Text style={styles.compRankText}>M{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.compName}>{c.fullName}</Text>
                <Text style={styles.compMeta}>Male alt</Text>
              </View>
              <Text style={styles.compEventTotal}>{eventTotal(c)} pts</Text>
            </View>
          ))}
          {fAlts.map((c, i) => (
            <View key={c.id + '_fa'} style={[styles.compRow, { opacity: 0.55 }]}>
              <View style={[styles.compRankBadge, { backgroundColor: COLORS.border }]}>
                <Text style={styles.compRankText}>F{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.compName}>{c.fullName}</Text>
                <Text style={styles.compMeta}>Female alt</Text>
              </View>
              <Text style={styles.compEventTotal}>{eventTotal(c)} pts</Text>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: SPACING.base, paddingTop: 56,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  title: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.accent, letterSpacing: 3 },
  closeBtn: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.textDim },
  tabBar: { borderBottomWidth: 1, borderBottomColor: COLORS.border, flexGrow: 0 },
  tabBarContent: { flexDirection: 'row', paddingHorizontal: SPACING.xs },
  tab: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: COLORS.primary },
  tabText: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  tabTextActive: { color: COLORS.primary },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  sectionTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 3, marginBottom: SPACING.sm },
  cadetRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.md, marginBottom: SPACING.sm,
  },
  cadetName: { fontFamily: FONTS.subheading, fontSize: SIZES.base, color: COLORS.text },
  cadetSub: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  cadetScore: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.accent },
  fieldLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2, marginBottom: SPACING.xs },
  input: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1,
    borderColor: COLORS.border, color: COLORS.text, fontFamily: FONTS.regular,
    fontSize: SIZES.base, padding: SPACING.md,
  },
  btn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, padding: SPACING.base, alignItems: 'center' },
  btnText: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.onPrimary, letterSpacing: 3 },
  chip: {
    borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.round,
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs, backgroundColor: COLORS.surface,
  },
  chipActive: { backgroundColor: COLORS.primary + '33', borderColor: COLORS.primary },
  chipText: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted },
  row: { flexDirection: 'row', marginBottom: SPACING.base },
  challengeRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.md, marginBottom: SPACING.sm,
  },
  sessionAdminRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.md, marginBottom: SPACING.sm,
  },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  badgeTile: {
    width: 75, backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, padding: SPACING.sm, alignItems: 'center',
  },
  badgeTileActive: { borderColor: COLORS.accent, backgroundColor: COLORS.accent + '22' },
  badgeIcon: { fontSize: 24 },
  badgeName: { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textMuted, textAlign: 'center', lineHeight: 12 },
  ribbonAdminRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.sm, marginBottom: SPACING.sm, gap: SPACING.sm,
  },
  ribbonStripes: { flexDirection: 'row', width: 30, height: 36, borderRadius: 3, overflow: 'hidden' },
  ribbonStripe: { flex: 1 },
  ribbonCount: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.primary, minWidth: 28, textAlign: 'center' },
  ribbonBtn: {
    width: 32, height: 32, borderRadius: RADIUS.sm, borderWidth: 1,
    borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center',
    backgroundColor: COLORS.surface,
  },
  ribbonBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.textDim },
  // Lock screen
  lockScreen: { flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
  lockIcon: { fontSize: 56, marginBottom: SPACING.base },
  lockTitle: { fontFamily: FONTS.heading, fontSize: SIZES.xxl, color: COLORS.accent, letterSpacing: 4, marginBottom: SPACING.xs },
  lockSub: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted, marginBottom: SPACING.xl },
  passwordInput: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1,
    borderColor: COLORS.border, color: COLORS.text, fontFamily: FONTS.regular,
    fontSize: SIZES.base, padding: SPACING.md, width: '100%', textAlign: 'center', marginBottom: SPACING.base,
  },
  lockBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, padding: SPACING.base, width: '100%', alignItems: 'center' },
  lockBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.onPrimary, letterSpacing: 3 },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: SPACING.base,
    borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.background,
  },
  modalTitle: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text, letterSpacing: 2 },
  modalCancel: { fontFamily: FONTS.regular, fontSize: SIZES.base, color: COLORS.textMuted },
  modalSave: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.primary },
  // Competition Team Builder
  compSplitBtn: {
    flex: 1, paddingVertical: SPACING.sm, borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    alignItems: 'center',
  },
  compSplitBtnActive: { backgroundColor: COLORS.primary + '33', borderColor: COLORS.primary },
  compSplitText: { fontFamily: FONTS.subheading, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
  compTotalCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, padding: SPACING.lg,
    marginBottom: SPACING.base, alignItems: 'center',
    borderWidth: 1.5, borderColor: COLORS.primary,
  },
  compTotalScore: { fontFamily: FONTS.heading, fontSize: 48, color: COLORS.primary },
  compTotalLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2 },
  compTotalSub: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 4 },
  compRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    padding: SPACING.md, marginBottom: SPACING.sm,
    gap: SPACING.md, borderWidth: 1, borderColor: COLORS.border,
  },
  compRankBadge: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: COLORS.surfaceAlt,
    justifyContent: 'center', alignItems: 'center',
  },
  compRankText: { fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.accent },
  compName: { fontFamily: FONTS.subheading, fontSize: SIZES.base, color: COLORS.text },
  compMeta: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim },
  compEventTotal: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.accent },
  compEventBreak: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim },
});
