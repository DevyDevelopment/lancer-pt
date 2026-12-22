import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SIZES, SPACING } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header as UIHeader, useToast } from '../../components/ui';
import {
  listenGroupChallenges,
  listenGroupChallengeMembers,
  acceptGroupChallengeInvite,
  declineGroupChallengeInvite,
  claimGroupChallengeBonus,
} from '../../firebase/firestoreService';
import { useAuth } from '../../hooks/useAuth';

const TYPE_META = {
  pushup_reps:   { icon: '', unit: 'reps',     label: 'Push-Up Reps'    },
  plank_seconds: { icon: '', unit: 'seconds',   label: 'Plank Seconds'   },
  mile_run:      { icon: '', unit: 'miles',     label: 'Miles Completed' },
  any_session:   { icon: '', unit: 'sessions', label: 'Any PT Sessions' },
};

function formatAmount(type, amount) {
  if (!amount && amount !== 0) return '—';
  if (type === 'plank_seconds') {
    const m = Math.floor(amount / 60);
    const s = String(amount % 60).padStart(2, '0');
    return m > 0 ? `${m}m ${s}s` : `${amount}s`;
  }
  return amount.toLocaleString();
}

export default function GroupChallengeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { cadet, refreshCadet } = useAuth();

  const [challenges,  setChallenges]  = useState([]);
  const [selected,    setSelected]    = useState(null);
  // members for the selected challenge, keyed by challengeId
  const [membersMap,  setMembersMap]  = useState({});
  const [refreshing,  setRefreshing]  = useState(false);
  const [claiming,    setClaiming]    = useState(false);

  const memberUnsubRef = useRef(null);

  // ── Subscribe to group challenges ──────────────────────────────────────────
  useEffect(() => {
    const unsub = listenGroupChallenges(list => {
      setChallenges(list);
      setSelected(prev => {
        if (!prev && list.length > 0) return list[0];
        if (prev && !list.find(c => c.id === prev.id)) return list[0] || null;
        if (prev) return list.find(c => c.id === prev.id) || null;
        return null;
      });
    });
    return unsub;
  }, []);

  // ── Subscribe to members of the selected challenge ─────────────────────────
  useEffect(() => {
    memberUnsubRef.current?.();
    memberUnsubRef.current = null;

    if (!selected) return;

    memberUnsubRef.current = listenGroupChallengeMembers(selected.id, docs => {
      setMembersMap(prev => ({ ...prev, [selected.id]: docs }));
    });

    return () => { memberUnsubRef.current?.(); };
  }, [selected?.id]);

  // ── Pull-to-refresh ────────────────────────────────────────────────────────
  async function onRefresh() {
    setRefreshing(true);
    await refreshCadet();
    setRefreshing(false);
  }

  // ── Invite handlers ────────────────────────────────────────────────────────
  async function handleAccept(challengeId) {
    try {
      await acceptGroupChallengeInvite(challengeId, cadet.id);
      refreshCadet();
    } catch (e) {
      console.warn('[GroupChallenge] accept error:', e.message);
      toast.show('Could not join the goal. Try again.', 'error');
    }
  }

  async function handleDecline(challengeId) {
    try {
      await declineGroupChallengeInvite(challengeId, cadet.id);
      refreshCadet();
    } catch (e) {
      console.warn('[GroupChallenge] decline error:', e.message);
      toast.show('Could not decline the invite. Try again.', 'error');
    }
  }

  async function handleClaimBonus(challenge) {
    if (claiming) return;
    setClaiming(true);
    try {
      const awarded = await claimGroupChallengeBonus(challenge.id, cadet.id, challenge.bonusPoints);
      if (awarded) {
        refreshCadet();
        toast.show(`+${challenge.bonusPoints} pts added to your Lancer Score`);
      } else {
        toast.show('You already claimed this bonus', 'info');
      }
    } catch (e) {
      toast.show(e.message || 'Could not claim the bonus', 'error');
    }
    setClaiming(false);
  }

  // ── Derived data ───────────────────────────────────────────────────────────
  const pendingInvites = cadet?.groupInvites || [];

  // Challenges where this cadet is an ACTIVE member
  const selectedMembers = selected ? (membersMap[selected.id] || []) : [];
  const myMember        = cadet ? selectedMembers.find(m => m.uid === cadet.id) : null;
  const isMember        = myMember?.status === 'active';
  const activeMembers   = selectedMembers
    .filter(m => m.status === 'active')
    .sort((a, b) => (b.total || 0) - (a.total || 0));

  // ── Empty state ────────────────────────────────────────────────────────────
  if (challenges.length === 0 && pendingInvites.length === 0) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <UIHeader title="Group goals" onBack={() => navigation.goBack()} />
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>NO ACTIVE GOALS</Text>
          <Text style={styles.emptySub}>
            Your admin will create a group challenge and invite you.{'\n'}
            Check back soon!
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <UIHeader title="Group goals" subtitle="Team up on a shared target" onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >

        {/* ── Pending invites ──────────────────────────────────────────────── */}
        {pendingInvites.length > 0 && (
          <View style={styles.inviteSection}>
            <Text style={styles.inviteSectionTitle}>YOU HAVE {pendingInvites.length} INVITE{pendingInvites.length > 1 ? 'S' : ''}</Text>
            {pendingInvites.map(inv => (
              <View key={inv.challengeId} style={styles.inviteCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inviteTitle}>{inv.challengeTitle}</Text>
                  <Text style={styles.inviteSub}>You were invited to join this group goal</Text>
                </View>
                <View style={styles.inviteActions}>
                  <TouchableOpacity
                    style={styles.acceptBtn}
                    onPress={() => handleAccept(inv.challengeId)}
                  >
                    <Text style={styles.acceptBtnText}>JOIN</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.declineBtn}
                    onPress={() => handleDecline(inv.challengeId)}
                  >
                    <Text style={styles.declineBtnText}>DECLINE</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* ── Challenge selector tabs ──────────────────────────────────────── */}
        {challenges.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
            {challenges.map(c => (
              <TouchableOpacity
                key={c.id}
                style={[styles.tab, selected?.id === c.id && styles.tabActive]}
                onPress={() => setSelected(c)}
              >
                <Text style={[styles.tabText, selected?.id === c.id && styles.tabTextActive]}>
                  {c.title}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* ── Challenge card ───────────────────────────────────────────────── */}
        {selected && (
          <ChallengeCard
            challenge={selected}
            myMember={myMember}
            memberCount={activeMembers.length}
            onClaim={() => handleClaimBonus(selected)}
            claiming={claiming}
          />
        )}

        {/* ── Leaderboard (active members only) ───────────────────────────── */}
        {selected && isMember && (
          <>
            <Text style={styles.sectionTitle}>TEAM LEADERBOARD</Text>
            {activeMembers.length === 0 ? (
              <Text style={styles.noContribs}>No contributions yet — complete a PT session!</Text>
            ) : (
              activeMembers.map((m, i) => (
                <MemberRow
                  key={m.uid}
                  rank={i + 1}
                  member={m}
                  isMe={m.uid === cadet?.id}
                  challengeType={selected.type}
                />
              ))
            )}
          </>
        )}

        {/* ── Not-a-member message ─────────────────────────────────────────── */}
        {selected && !isMember && myMember?.status !== 'invited' && (
          <View style={styles.notMemberCard}>
            <Ionicons name="lock-closed-outline" size={24} color={COLORS.textDim} />
            <Text style={styles.notMemberText}>
              Ask your admin to invite you to this goal.
            </Text>
          </View>
        )}

        {/* ── Pending acceptance notice ────────────────────────────────────── */}
        {selected && myMember?.status === 'invited' && (
          <View style={styles.pendingCard}>
            <Text style={styles.pendingText}>
              You have a pending invite for this goal. Accept it above to contribute!
            </Text>
          </View>
        )}

        {/* ── How it works ────────────────────────────────────────────────── */}
        <View style={styles.howCard}>
          <Text style={styles.howTitle}>HOW IT WORKS</Text>
          <HowRow text="Admin invites you to a group goal" />
          <HowRow text="Accept the invite to join the team" />
          <HowRow text="Complete PT sessions — contributions auto-track" />
          <HowRow text="See your rank on the team leaderboard" />
        </View>

      </ScrollView>
    </View>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────


function ChallengeCard({ challenge, myMember, memberCount, onClaim, claiming }) {
  const meta         = TYPE_META[challenge.type] || TYPE_META.any_session;
  const current      = challenge.current || 0;
  const target       = challenge.target  || 1;
  const pct          = Math.min(100, Math.round((current / target) * 100));
  const isComplete   = current >= target;
  const hasBonus     = (challenge.bonusPoints || 0) > 0;
  const canClaim     = isComplete && hasBonus && myMember?.status === 'active' && !myMember?.bonusClaimed;

  return (
    <View style={[styles.challengeCard, isComplete && styles.challengeCardDone]}>
      <View style={styles.challengeTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.challengeTitle}>{challenge.title}</Text>
          {!!challenge.description && (
            <Text style={styles.challengeDesc}>{challenge.description}</Text>
          )}
          <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: 4, flexWrap: 'wrap' }}>
            <Text style={styles.challengeType}>{meta.label}</Text>
            {memberCount > 0 && (
              <Text style={styles.challengeType}>
                <Ionicons name="people" size={11} color={COLORS.primary} /> {memberCount} active
              </Text>
            )}
          </View>
        </View>
        <View style={{ gap: 4 }}>
          {hasBonus && (
            <View style={styles.bonusBadge}>
              <Text style={styles.bonusBadgeText}>+{challenge.bonusPoints} PTS</Text>
            </View>
          )}
          {isComplete && (
            <View style={styles.completeBadge}>
              <Text style={styles.completeText}>✓ DONE</Text>
            </View>
          )}
        </View>
      </View>

      {/* Progress bar */}
      <View style={styles.progressRow}>
        <Text style={styles.progressLabel}>
          {formatAmount(challenge.type, current)} / {formatAmount(challenge.type, target)} {meta.unit}
        </Text>
        <Text style={[styles.progressPct, { color: isComplete ? COLORS.success : COLORS.primary }]}>
          {pct}%
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[
          styles.progressFill,
          { width: `${pct}%`, backgroundColor: isComplete ? COLORS.success : COLORS.primary },
        ]} />
      </View>

      {/* My contribution */}
      {myMember?.status === 'active' && (
        <View style={styles.myContrib}>
          <Ionicons name="person-circle-outline" size={14} color={COLORS.accent} />
          <Text style={styles.myContribText}>
            My contribution:{' '}
            <Text style={{ color: COLORS.accent, fontFamily: FONTS.heading }}>
              {formatAmount(challenge.type, myMember.total)}
            </Text>{' '}
            {meta.unit}
          </Text>
        </View>
      )}

      {/* Completion bonus claim */}
      {canClaim && (
        <TouchableOpacity
          style={[styles.claimBtn, claiming && { opacity: 0.5 }]}
          onPress={onClaim}
          disabled={claiming}
        >
          <Text style={styles.claimBtnText}>
            {claiming ? 'CLAIMING...' : `CLAIM +${challenge.bonusPoints} PTS BONUS`}
          </Text>
        </TouchableOpacity>
      )}
      {isComplete && hasBonus && myMember?.bonusClaimed && (
        <View style={styles.claimedBadge}>
          <Text style={styles.claimedText}>✓ BONUS CLAIMED</Text>
        </View>
      )}
    </View>
  );
}

function MemberRow({ rank, member, isMe, challengeType }) {
  const meta   = TYPE_META[challengeType] || TYPE_META.any_session;
  
  return (
    <View style={[styles.memberRow, isMe && styles.memberRowMe]}>
      <Text style={styles.rankText}>
        {`#${rank}`}
      </Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.memberName, isMe && { color: COLORS.accent }]}>
          {member.nickname || 'Cadet'}{isMe ? ' (you)' : ''}
        </Text>
      </View>
      <Text style={styles.memberAmount}>
        {formatAmount(challengeType, member.total)}{' '}
        <Text style={styles.memberUnit}>{meta.unit}</Text>
      </Text>
    </View>
  );
}

function HowRow({ text }) {
  return (
    <View style={styles.howRow}>
      <View style={styles.howDot} />
      <Text style={styles.howText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  howDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.primary, marginTop: 7 },
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll:    { padding: SPACING.xl, paddingBottom: 80 },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl, paddingTop: 56, paddingBottom: SPACING.md,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  backBtn:     { width: 40, alignItems: 'flex-start' },
  headerTitle: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.accent, letterSpacing: 3 },

  // ── Pending invites
  inviteSection: {
    backgroundColor: COLORS.secondary + '11',
    borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.secondary + '44',
    padding: SPACING.base, marginBottom: SPACING.xl,
  },
  inviteSectionTitle: {
    fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.secondary,
    letterSpacing: 2, marginBottom: SPACING.sm,
  },
  inviteCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.secondary + '55',
    padding: SPACING.md, marginBottom: SPACING.sm, gap: SPACING.sm,
  },
  inviteTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.base, color: COLORS.text },
  inviteSub:   { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 2 },
  inviteActions: { flexDirection: 'row', gap: SPACING.xs },
  acceptBtn: {
    backgroundColor: COLORS.primary, borderRadius: RADIUS.sm,
    borderWidth: 1, borderColor: COLORS.primary,
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs,
  },
  acceptBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.onPrimary, letterSpacing: 1 },
  declineBtn: {
    backgroundColor: COLORS.danger + '11', borderRadius: RADIUS.sm,
    borderWidth: 1, borderColor: COLORS.danger + '66',
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs,
  },
  declineBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.danger, letterSpacing: 1 },

  // ── Challenge selector tabs
  tabs: { flexGrow: 0, marginBottom: SPACING.base, marginHorizontal: -SPACING.xl, paddingHorizontal: SPACING.xl },
  tab: {
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs,
    borderRadius: RADIUS.round, borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: COLORS.surface, marginRight: SPACING.sm,
  },
  tabActive:     { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText:       { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textDim },
  tabTextActive: { color: COLORS.onPrimary },

  // ── Challenge card
  challengeCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1.5, borderColor: COLORS.primary + '55',
    padding: SPACING.base, marginBottom: SPACING.xl,
  },
  challengeCardDone: { borderColor: COLORS.success + '77' },
  challengeTop: { flexDirection: 'row', gap: SPACING.md, marginBottom: SPACING.md, alignItems: 'flex-start' },
  challengeIcon:  { fontSize: 32 },
  challengeTitle: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text, letterSpacing: 1 },
  challengeDesc:  { fontFamily: FONTS.light, fontSize: SIZES.sm, color: COLORS.textMuted, marginTop: 2 },
  challengeType:  { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.primary, letterSpacing: 2 },
  completeBadge: {
    backgroundColor: COLORS.success + '22', borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm, paddingVertical: 4,
    borderWidth: 1, borderColor: COLORS.success,
  },
  completeText: { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.success, letterSpacing: 2 },
  bonusBadge: {
    backgroundColor: COLORS.accent + '22', borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm, paddingVertical: 4,
    borderWidth: 1, borderColor: COLORS.accent,
  },
  bonusBadgeText: { fontFamily: FONTS.heading, fontSize: SIZES.xs, color: COLORS.accent, letterSpacing: 2 },
  claimBtn: {
    marginTop: SPACING.sm, backgroundColor: COLORS.accent + '22',
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.accent,
    padding: SPACING.sm, alignItems: 'center',
  },
  claimBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.accent, letterSpacing: 2 },
  claimedBadge: {
    marginTop: SPACING.sm, backgroundColor: COLORS.success + '22',
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.success,
    padding: SPACING.sm, alignItems: 'center',
  },
  claimedText: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.success, letterSpacing: 2 },

  progressRow:  { flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACING.xs },
  progressLabel: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted },
  progressPct:   { fontFamily: FONTS.heading, fontSize: SIZES.lg },
  progressTrack: { height: 10, backgroundColor: COLORS.border, borderRadius: RADIUS.round, overflow: 'hidden' },
  progressFill:  { height: '100%', borderRadius: RADIUS.round },

  myContrib: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.xs,
    marginTop: SPACING.sm, paddingTop: SPACING.sm,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  myContribText: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted },

  // ── Section + leaderboard
  sectionTitle: {
    fontFamily: FONTS.subheading, fontSize: SIZES.xs,
    color: COLORS.textDim, letterSpacing: 3, marginBottom: SPACING.sm,
  },
  noContribs: { fontFamily: FONTS.light, fontSize: SIZES.sm, color: COLORS.textDim, marginBottom: SPACING.xl },

  memberRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.md, marginBottom: SPACING.sm, gap: SPACING.sm,
  },
  memberRowMe:   { borderColor: COLORS.accent + '88' },
  rankText:      { fontFamily: FONTS.heading, fontSize: SIZES.base, width: 34, textAlign: 'center' },
  memberName:    { fontFamily: FONTS.subheading, fontSize: SIZES.base, color: COLORS.text },
  memberAmount:  { fontFamily: FONTS.heading, fontSize: SIZES.base, color: COLORS.text },
  memberUnit:    { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim },

  // ── Not-a-member / pending
  notMemberCard: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.base, marginBottom: SPACING.xl,
  },
  notMemberText: { fontFamily: FONTS.light, fontSize: SIZES.sm, color: COLORS.textDim, flex: 1, lineHeight: 18 },
  pendingCard: {
    backgroundColor: COLORS.warning + '11', borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.warning + '66',
    padding: SPACING.base, marginBottom: SPACING.xl,
  },
  pendingText: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.warning, lineHeight: 18 },

  // ── How it works
  howCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.base, marginTop: SPACING.base,
  },
  howTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 3, marginBottom: SPACING.md },
  howRow:   { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.sm, alignItems: 'flex-start' },
  howIcon:  { fontSize: 16, width: 24, textAlign: 'center' },
  howText:  { fontFamily: FONTS.light, fontSize: SIZES.sm, color: COLORS.textMuted, flex: 1, lineHeight: 18 },

  // ── Empty state
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.xxxl },
  emptyIcon:  { fontSize: 56, marginBottom: SPACING.base },
  emptyTitle: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.textMuted, letterSpacing: 3, marginBottom: SPACING.sm },
  emptySub:   { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textDim, textAlign: 'center', lineHeight: 20 },
});
