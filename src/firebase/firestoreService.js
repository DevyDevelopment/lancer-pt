import {
  doc, getDoc, setDoc, updateDoc, collection,
  addDoc, query, orderBy, limit, getDocs,
  onSnapshot, where, serverTimestamp, deleteDoc,
  writeBatch, increment, Timestamp, collectionGroup,
  runTransaction, deleteField,
} from 'firebase/firestore';
import { db, auth } from './config';
import { makeScoring } from './scoring';
import { makeAccess } from './access';
import { makeCalendar } from './calendar';

// ─── Scoring ───────────────────────────────────────────────────────────────
// Points, rank, badges, streaks, leaderboards and battalion totals change only
// through src/firebase/scoring.js (Firestore transactions run by the app).
// The rules for them live in src/utils/progressRules.js.

const scoring = makeScoring(db, () => auth.currentUser?.uid);
const access = makeAccess(db);
const calendar = makeCalendar(db);

// Fields an app-side profile edit never touches.
const PROTECTED_FIELDS = ['isAdmin', 'ribbons', 'createdAt', 'id'];
// A stale admin edit form must not overwrite points that changed meanwhile.
const ADMIN_LOCKED_FIELDS = [
  'lancerScore', 'totalSessions', 'challengeBonus', 'completedChallenges', 'streak', 'longestStreak',
  'lastSessionAt', 'lastSessionDay', 'lastDecayAt', 'decayStreak', 'decayTotal', 'scoreAdjust', 'pointsVersion',
  'bestPushupReps', 'bestPushupScore', 'bestPlankSeconds', 'bestPlankScore', 'bestPlankDisplay',
  'bestMileSeconds', 'bestMileScore', 'bestMileDisplay', 'ribbons', 'createdAt', 'id',
];

function omit(data, keys) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) if (!keys.includes(k)) out[k] = v;
  return out;
}

/** A random id the phone picks for a session, so a retried submit is never saved twice. */
export function newSessionId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `s${Date.now().toString(36)}${rand}`;
}

/**
 * Save a PT session. Scores it from the official tables, applies the daily
 * cap, and updates bests, points, tier, badges, streak, group goals,
 * leaderboards and battalion totals in one transaction.
 *
 * input: { type: 'pushup', pushupReps }
 *      | { type: 'plank', plankSeconds, plankWarnings? }
 *      | { type: 'mile', mileSeconds, mileIncomplete?, lapSplits? }
 *      plus optional sessionId (made here when missing; reuse it to retry).
 * returns: { sessionId, duplicate, score, scoreForRanking, isNewPB,
 *            lancerScore, oldTier, newTier, newBadges, streak }
 */
export async function submitSession(input) {
  const sessionId = input.sessionId || newSessionId();
  return scoring.submitSession({ ...input, sessionId });
}

/** True when a save failed because the phone is offline (retry later). */
export function isOfflineError(e) {
  const code = String(e?.code || '');
  return code.endsWith('unavailable') || code.endsWith('deadline-exceeded') || /network|offline|fetch/i.test(String(e?.message || ''));
}

function isPermissionError(e) {
  return String(e?.code || '').includes('permission-denied');
}

// ─── Cadets ────────────────────────────────────────────────────────────────

/**
 * Your own full profile, or another cadet's public profile (no age, goals
 * or invites). Admins get the full profile of anyone.
 */
export async function getCadet(uid) {
  try {
    const snap = await getDoc(doc(db, 'cadets', uid));
    if (snap.exists()) return { id: snap.id, ...snap.data() };
    if (uid === auth.currentUser?.uid) return null;
  } catch (e) {
    if (!isPermissionError(e)) throw e;
  }
  const pub = await getDoc(doc(db, 'publicProfiles', uid));
  return pub.exists() ? { id: pub.id, ...pub.data() } : null;
}

/**
 * Reject if `promise` takes longer than `ms`. Firestore writes wait for the
 * server, so with a bad connection they can hang; use this so a spinner
 * always ends with a real message.
 */
export function withTimeout(promise, ms = 20000, what = 'That') {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const e = new Error(`${what} is taking too long. Check your connection and try again.`);
        e.code = 'timeout';
        reject(e);
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function createCadet(uid, data) {
  await setDoc(doc(db, 'cadets', uid), {
    ...data,
    battalionCode: access.cleanKey(data?.battalionCode),
    isAdmin: false,
    lancerScore: 0,
    tier: 1,
    badges: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/** Update your own profile, then refresh your public profile and leaderboard name. */
export async function updateCadet(uid, data) {
  const safe = omit(data, PROTECTED_FIELDS);
  if (Object.keys(safe).length === 0) return;
  await updateDoc(doc(db, 'cadets', uid), {
    ...safe,
    updatedAt: serverTimestamp(),
  });
  scoring.syncMyProfile(uid).catch(e => console.warn('[updateCadet] profile sync failed:', e.message));
}

export function listenCadet(uid, callback, onError) {
  return onSnapshot(
    doc(db, 'cadets', uid),
    // Metadata changes too, so the caller hears when a new profile reaches the server.
    { includeMetadataChanges: true },
    // null means no profile yet (a new cadet), so the app can show the join screen.
    // The second argument is the snapshot metadata (hasPendingWrites, fromCache).
    snap => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null, snap.metadata),
    err  => { console.warn('[listenCadet] error:', err.message); onError?.(err); }
  );
}

export function listenSessions(uid, callback, limitCount = 10, onError) {
  const q = query(
    collection(db, 'scores', uid, 'sessions'),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    err  => { console.warn('[listenSessions] error:', err.message); onError?.(err); }
  );
}

// ─── Sessions ──────────────────────────────────────────────────────────────

/** @deprecated Use submitSession. Kept so older screens keep working. */
export async function saveSession(uid, sessionData) {
  const res = await submitSession(sessionData);
  return res.sessionId;
}

export async function getSessions(uid, limitCount = 10) {
  const q = query(
    collection(db, 'scores', uid, 'sessions'),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Delete a session (yours, or anyone's as an admin) and rebuild that cadet's totals. */
export async function deleteSession(uid, sessionId) {
  await scoring.deleteSession(uid, sessionId);
}



export async function countTodaySessions(uid, type) {
  // Use single-field range only to avoid composite index requirement.
  // Filter by type client-side.
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const q = query(
    collection(db, 'scores', uid, 'sessions'),
    where('createdAt', '>=', Timestamp.fromDate(startOfDay))
  );
  const snap = await getDocs(q);
  return snap.docs.filter(d => d.data().type === type).length;
}

/** Admin: correct a session's points. Only `score` can change; totals are rebuilt. */
export async function updateSession(uid, sessionId, data) {
  if (data?.score === undefined) throw new Error('Only a session score can be edited.');
  await scoring.updateSessionScore(uid, sessionId, data.score);
}

// ─── Comp PT Team ───────────────────────────────────────────────────────────

export async function saveCompPTSession(uid, sessionData) {
  const ref = collection(db, 'cadets', uid, 'compPTSessions');
  const docRef = await addDoc(ref, {
    ...sessionData,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function getCompPTSessions(uid, limitCount = 50) {
  const q = query(
    collection(db, 'cadets', uid, 'compPTSessions'),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export function listenCompPTSessions(uid, callback, onError) {
  const q = query(
    collection(db, 'cadets', uid, 'compPTSessions'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    err  => { console.warn('[listenCompPTSessions] error:', err.message); onError?.(err); }
  );
}

export async function deleteCompPTSession(uid, sessionId) {
  await deleteDoc(doc(db, 'cadets', uid, 'compPTSessions', sessionId));
}

// ─── Competition Events ─────────────────────────────────────────────────────
// Stored at: compEvents/{eventId}
// Each member's score is ALSO saved to cadets/{uid}/compPTSessions

export async function saveCompEvent(eventData) {
  const ref    = collection(db, 'compEvents');
  const docRef = await addDoc(ref, { ...eventData, createdAt: serverTimestamp() });
  return docRef.id;
}

export async function updateCompEvent(eventId, eventData) {
  await updateDoc(doc(db, 'compEvents', eventId), {
    ...eventData,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCompEvent(eventId) {
  await deleteDoc(doc(db, 'compEvents', eventId));
}

export function listenCompEvents(callback, onError) {
  const q = query(
    collection(db, 'compEvents'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    err  => { console.warn('[listenCompEvents] error:', err.message); onError?.(err); }
  );
}

export async function getLastCompScore(uid) {
  // Returns the cadet's most recent competition session total score (for arrow comparison)
  const q = query(
    collection(db, 'cadets', uid, 'compPTSessions'),
    where('mode', '==', 'competition'),
    orderBy('createdAt', 'desc'),
    limit(1)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data().totalScore ?? null;
}

// ─── Leaderboard ───────────────────────────────────────────────────────────

export function listenLeaderboard(board, callback, filterType = 'all_time', gender = 'all') {
  const ref = collection(db, 'leaderboard', board, 'entries');
  const q = query(ref, orderBy('score', 'desc'), limit(100));
  return onSnapshot(
    q,
    snap => {
      let entries = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => !e.injured);
      if (gender !== 'all') entries = entries.filter(e => e.gender === gender);

      if (filterType === 'today') {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        entries = entries.filter(e => (e.updatedAt?.toMillis?.() || 0) >= start.getTime());
      } else if (filterType === 'this_week') {
        const start = new Date();
        start.setDate(start.getDate() - start.getDay()); // back to Sunday
        start.setHours(0, 0, 0, 0);
        entries = entries.filter(e => (e.updatedAt?.toMillis?.() || 0) >= start.getTime());
      }

      callback(entries);
    },
    err => console.warn('[listenLeaderboard] snapshot error:', err.message)
  );
}

/** @deprecated Leaderboards are written by submitSession. No-op. */
export async function updateLeaderboard() {}

/** Copy a cadet's name, rank, company and injury flag to the boards and their public profile. */
export async function syncLeaderboardProfile(uid) {
  try { await scoring.syncMyProfile(uid); }
  catch (e) { console.warn('[syncLeaderboardProfile] failed:', e.message); }
}

// ─── Challenges ────────────────────────────────────────────────────────────

export function listenChallenges(callback) {
  // Avoid composite index requirement: orderBy only, filter active client-side
  const q = query(
    collection(db, 'challenges'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.active !== false)),
    err  => console.warn('[listenChallenges] snapshot error:', err.message)
  );
}

export async function createChallenge(data) {
  return addDoc(collection(db, 'challenges'), {
    ...data,
    active: true,
    createdAt: serverTimestamp(),
  });
}

export async function updateChallenge(id, data) {
  await updateDoc(doc(db, 'challenges', id), data);
}

/** Claim a bonus challenge. Returns true if awarded, false if already claimed. */
export async function claimChallenge(uid, challengeId) {
  return scoring.claimChallenge(challengeId);
}

export async function deleteChallenge(id) {
  await deleteDoc(doc(db, 'challenges', id));
}

// ─── Cadet Challenge ───────────────────────────────────────────────────────

export async function saveCadetChallengeSession(uid, data) {
  const ref = await addDoc(collection(db, 'cadetChallenge', uid, 'sessions'), {
    ...data,
    createdAt: serverTimestamp(),
  });
  scoring.writeCCBoard(uid).catch(e => console.warn('[CC board]', e.message));
  return ref;
}

export async function getCadetChallengeSessions(uid) {
  const q = query(
    collection(db, 'cadetChallenge', uid, 'sessions'),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function updateCadetChallengeSession(uid, sessionId, data) {
  // Read-then-write to preserve createdAt while replacing all score fields
  const ref = doc(db, 'cadetChallenge', uid, 'sessions', sessionId);
  const snap = await getDoc(ref);
  const createdAt = snap.data()?.createdAt;
  await setDoc(ref, { ...data, createdAt });
  scoring.writeCCBoard(uid).catch(e => console.warn('[CC board]', e.message));
}

export async function deleteCadetChallengeSession(uid, sessionId) {
  await deleteDoc(doc(db, 'cadetChallenge', uid, 'sessions', sessionId));
  scoring.writeCCBoard(uid).catch(e => console.warn('[CC board]', e.message));
}

// ─── Admin ─────────────────────────────────────────────────────────────────

export async function getAdminConfig() {
  const snap = await getDoc(doc(db, 'admin', 'config'));
  return snap.exists() ? snap.data() : null;
}

export async function updateAdminConfig(data) {
  // Secrets never live in admin/config (every cadet can read it).
  // Strip them from the write and delete any copy left in Firestore.
  const { anthropicApiKey, adminPassword, ...safe } = data || {};
  await setDoc(doc(db, 'admin', 'config'), {
    ...safe,
    anthropicApiKey: deleteField(),
    adminPassword:   deleteField(),
  }, { merge: true });
  // Make the code typed in Config actually work for new cadets joining.
  const code = (safe.battalionCode || '').trim().toUpperCase();
  if (/^[A-Z0-9-]{8,32}$/.test(code)) {
    await setDoc(doc(db, 'battalion', code), { active: true, updatedAt: serverTimestamp() }, { merge: true });
  }
}

/**
 * Every cadet. Admins get full profiles; everyone else gets public profiles
 * (used by the company board and comp team views).
 */
export async function getAllCadets() {
  try {
    const snap = await getDocs(collection(db, 'cadets'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    if (!isPermissionError(e)) throw e;
    const snap = await getDocs(collection(db, 'publicProfiles'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
}

/** Admin: edit a cadet's profile, badges or admin flag. Points are rebuilt from sessions, never typed in. */
export async function adminUpdateCadet(uid, data) {
  await updateDoc(doc(db, 'cadets', uid), {
    ...omit(data, ADMIN_LOCKED_FIELDS),
    updatedAt: serverTimestamp(),
  });
  await syncLeaderboardProfile(uid);
}

// ─── Ribbons ───────────────────────────────────────────────────────────────

export async function grantRibbon(uid, ribbonId) {
  await updateDoc(doc(db, 'cadets', uid), { [`ribbons.${ribbonId}`]: increment(1) });
}

export async function revokeRibbon(uid, ribbonId) {
  await runTransaction(db, async tx => {
    const ref = doc(db, 'cadets', uid);
    const count = (await tx.get(ref)).data()?.ribbons?.[ribbonId] || 0;
    tx.update(ref, { [`ribbons.${ribbonId}`]: count > 1 ? count - 1 : deleteField() });
  });
}

// ─── Injury Mode ───────────────────────────────────────────────────────────

export async function setInjuryStatus(uid, injured) {
  await updateDoc(doc(db, 'cadets', uid), { injured, injuredAt: injured ? serverTimestamp() : null });
  // Injured cadets are hidden from the boards.
  await syncLeaderboardProfile(uid);
}

// ─── Goals ─────────────────────────────────────────────────────────────────

export async function updateGoals(uid, goals) {
  await updateDoc(doc(db, 'cadets', uid), { goals });
}

// ─── Group Challenges ─────────────────────────────────────────────────────────
// groupChallenges/{id}  →  members/{uid}
//
// members/{uid} schema:
//   uid         – string (cadet uid, also the doc ID)
//   nickname    – string
//   status      – 'invited' | 'active'
//   total       – number (this member's cumulative contribution)
//   invitedAt   – Timestamp
//   joinedAt    – Timestamp | null
//
// Challenge types:
//   'pushup_reps'    – total push-up reps from sessions
//   'plank_seconds'  – total plank seconds held
//   'mile_run'       – total miles completed (1 per completion)
//   'any_session'    – any PT session (1 per session, any type)

export function listenGroupChallenges(callback, onError) {
  const q = query(
    collection(db, 'groupChallenges'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.active !== false)),
    err  => { console.warn('[listenGroupChallenges] error:', err.message); onError?.(err); }
  );
}

export function listenGroupChallengeMembers(challengeId, callback, onError) {
  const q = query(
    collection(db, 'groupChallenges', challengeId, 'members'),
    orderBy('total', 'desc')
  );
  return onSnapshot(
    q,
    snap => callback(snap.docs.map(d => ({ uid: d.id, ...d.data() }))),
    err  => { console.warn('[listenGroupChallengeMembers] error:', err.message); onError?.(err); }
  );
}

export async function createGroupChallenge(data) {
  return addDoc(collection(db, 'groupChallenges'), {
    ...data,
    current: 0,
    active:  true,
    createdAt: serverTimestamp(),
  });
}

export async function updateGroupChallenge(id, data) {
  await updateDoc(doc(db, 'groupChallenges', id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteGroupChallenge(id) {
  await deleteDoc(doc(db, 'groupChallenges', id));
}

/**
 * Invite a cadet to a group challenge.
 * Creates a members/{uid} doc with status 'invited' and pushes a notification
 * entry onto the cadet document (picked up by the existing listenCadet listener).
 */
export async function inviteToGroupChallenge(challengeId, challengeTitle, uid, nickname) {
  // Idempotent: don't re-invite if already present
  const memberRef  = doc(db, 'groupChallenges', challengeId, 'members', uid);
  const existing   = await getDoc(memberRef);
  if (existing.exists()) return;

  await setDoc(memberRef, {
    uid,
    nickname:  nickname || '',
    status:    'invited',
    total:     0,
    invitedAt: serverTimestamp(),
    joinedAt:  null,
    updatedAt: serverTimestamp(),
  });

  // Push notification entry onto cadet doc so listenCadet picks it up
  const cadetSnap = await getDoc(doc(db, 'cadets', uid));
  if (cadetSnap.exists()) {
    const invites = cadetSnap.data().groupInvites || [];
    if (!invites.find(i => i.challengeId === challengeId)) {
      await updateDoc(doc(db, 'cadets', uid), {
        groupInvites: [...invites, { challengeId, challengeTitle }],
      });
    }
  }
}

/**
 * Remove a member (invited or active) from a group challenge.
 * If they were active, their contribution total is subtracted from the challenge.
 */
export async function removeFromGroupChallenge(challengeId, uid) {
  const memberRef  = doc(db, 'groupChallenges', challengeId, 'members', uid);
  const memberSnap = await getDoc(memberRef);
  if (!memberSnap.exists()) return;

  const { total = 0, status } = memberSnap.data();
  const batch = writeBatch(db);
  batch.delete(memberRef);
  if (status === 'active' && total > 0) {
    batch.update(doc(db, 'groupChallenges', challengeId), {
      current: increment(-total), updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();

  // Clean up invite notification on cadet doc if still pending
  if (status === 'invited') {
    try {
      const cadetSnap = await getDoc(doc(db, 'cadets', uid));
      if (cadetSnap.exists()) {
        await updateDoc(doc(db, 'cadets', uid), {
          groupInvites: (cadetSnap.data().groupInvites || []).filter(i => i.challengeId !== challengeId),
        });
      }
    } catch (_) {}
  }
}

/** Cadet accepts a group challenge invite. */
export async function acceptGroupChallengeInvite(challengeId, uid) {
  await updateDoc(doc(db, 'groupChallenges', challengeId, 'members', uid), {
    status:   'active',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  // Remove invite notification from cadet doc
  const cadetSnap = await getDoc(doc(db, 'cadets', uid));
  if (cadetSnap.exists()) {
    await updateDoc(doc(db, 'cadets', uid), {
      groupInvites: (cadetSnap.data().groupInvites || []).filter(i => i.challengeId !== challengeId),
    });
  }
}

/** Cadet declines a group challenge invite. */
export async function declineGroupChallengeInvite(challengeId, uid) {
  await deleteDoc(doc(db, 'groupChallenges', challengeId, 'members', uid));
  const cadetSnap = await getDoc(doc(db, 'cadets', uid));
  if (cadetSnap.exists()) {
    await updateDoc(doc(db, 'cadets', uid), {
      groupInvites: (cadetSnap.data().groupInvites || []).filter(i => i.challengeId !== challengeId),
    });
  }
}

/**
 * Admin force-adds a cadet directly to active status — no invite/accept step.
 * Idempotent: if already a member (any status) we upgrade them to active.
 */
export async function forceAddToGroupChallenge(challengeId, uid, nickname) {
  const memberRef  = doc(db, 'groupChallenges', challengeId, 'members', uid);
  const existing   = await getDoc(memberRef);
  if (existing.exists()) {
    if (existing.data().status !== 'active') {
      await updateDoc(memberRef, { status: 'active', joinedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } else {
    await setDoc(memberRef, {
      uid,
      nickname:  nickname || '',
      status:    'active',
      total:     0,
      invitedAt: serverTimestamp(),
      joinedAt:  serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  // Clean up any pending invite notification on the cadet doc
  try {
    const cadetSnap = await getDoc(doc(db, 'cadets', uid));
    if (cadetSnap.exists()) {
      const invites = cadetSnap.data().groupInvites || [];
      if (invites.some(i => i.challengeId === challengeId)) {
        await updateDoc(doc(db, 'cadets', uid), {
          groupInvites: invites.filter(i => i.challengeId !== challengeId),
        });
      }
    }
  } catch (_) {}
}

/** Claim your bonus for a finished group goal. Returns true if awarded. */
export async function claimGroupChallengeBonus(challengeId) {
  return scoring.claimGroupChallengeBonus(challengeId);
}

/** @deprecated Group goals are credited by submitSession. No-op. */
export async function contributeToGroupChallenge() {}

/** @deprecated Group goals are credited by submitSession. No-op. */
export async function autoContributeSession() {}

// ─── Calendar Events ─────────────────────────────────────────────────────────
// events/{id}
//   date     – 'YYYY-MM-DD'  (string, used for lexicographic range queries)
//   title    – string
//   category – string (matches CATEGORY_COLORS keys in calendarEvents.js)
//   description – string (optional)
//   endDate  – 'YYYY-MM-DD'  (optional, multi-day events)

// PDF calendar import and the live month view live in src/firebase/calendar.js.
export const { getEventsBetween, listenMonthEvents, publishCalendarImport } = calendar;

export function listenUpcomingEvents(callback, limitCount = 8, onError) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Local date, not UTC: toISOString() would roll over to tomorrow on a US evening.
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const q = query(
    collection(db, 'events'),
    where('date', '>=', todayStr),
    orderBy('date', 'asc'),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    err  => { console.warn('[listenUpcomingEvents] error:', err.message); onError?.(err); }
  );
}

export async function getEventsByMonth(year, month) {
  // month is 1-indexed
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const endMonth  = month === 12 ? 1 : month + 1;
  const endYear   = month === 12 ? year + 1 : year;
  const endDate   = `${endYear}-${String(endMonth).padStart(2, '0')}-01`;
  const q = query(
    collection(db, 'events'),
    where('date', '>=', startDate),
    where('date', '<',  endDate),
    orderBy('date', 'asc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function createEvent(data) {
  return addDoc(collection(db, 'events'), {
    ...data,
    createdAt: serverTimestamp(),
  });
}

export async function updateEvent(id, data) {
  await updateDoc(doc(db, 'events', id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteEvent(id) {
  await deleteDoc(doc(db, 'events', id));
}

// ─── Rank Decay ────────────────────────────────────────────────────────────
// Call on app load — reduces lancerScore 5% if inactive 7+ days, max 3 decays

/** Rank decay: 5% after 7 idle days, weekly, at most 3 in a row, never when injured. Runs at sign-in. */
export async function applyRankDecay(uid) {
  try { return await scoring.applyRankDecay(uid); }
  catch (e) { return { decayed: false }; }
}

/** Sign-in housekeeping: score upgrade, rank decay, Iron badge check. Never throws. */
export async function onSignedIn(uid) {
  try {
    await scoring.ensureUpgraded(uid);
    await scoring.applyRankDecay(uid);
    await scoring.checkIronHolder(uid);
  } catch (e) {
    console.warn('[onSignedIn]', e.message);
  }
}

// ─── Streaks ───────────────────────────────────────────────────────────────

/** @deprecated Streaks are updated by submitSession. No-op. */
export async function updateStreak() {}

// ─── Battalion Stats ───────────────────────────────────────────────────────

export async function getBattalionStats() {
  const snap = await getDoc(doc(db, 'admin', 'stats'));
  return snap.exists() ? snap.data() : { totalPTMinutes: 0, totalSessions: 0 };
}

/** @deprecated Battalion totals are updated by submitSession. No-op. */
export async function incrementBattalionStats() {}

// ─── CC Leaderboard ────────────────────────────────────────────────────────

export async function getCCLeaderboard() {
  try {
    const snap = await getDocs(query(collection(db, 'leaderboard', 'cc', 'entries'), orderBy('avgPercentile', 'desc'), limit(200)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => !e.injured);
  } catch (e) {
    console.error('[getCCLeaderboard] failed:', e.message);
    return [];
  }
}

// ─── Iron Badges ───────────────────────────────────────────────────────────
// IronMan  → #1 Male   on overall leaderboard with 300k+ lancerScore
// IronWoman → #1 Female on overall leaderboard with 300k+ lancerScore
// Max two holders at any time (one per gender).


/** @deprecated Iron badges move in submitSession and at sign-in. No-op. */
export async function updateIronBadges() {}

// Backwards-compat alias
export const updateIronManBadge = updateIronBadges;

// ─── Sessions by type (for progress charts) ────────────────────────────────

export async function getSessionsByType(uid, type, limitCount = 30) {
  const q = query(
    collection(db, 'scores', uid, 'sessions'),
    where('type', '==', type),
    orderBy('createdAt', 'asc'),
    limit(limitCount)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ─── Profile Photo ─────────────────────────────────────────────────────────

/**
 * Save a profile photo. Firebase Storage needs the paid plan, so the photo is
 * kept in Firestore as a small JPEG data URI on the cadet's own doc. Pick it
 * square and at low quality (about 0.25) so it stays well under the 1 MB doc limit.
 */
export const MAX_PHOTO_BYTES = 400 * 1024;
export async function uploadProfilePhoto(uid, localUri) {
  const response = await fetch(localUri);
  const blob = await response.blob();
  const dataUri = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Could not read the photo.'));
    reader.readAsDataURL(blob);
  });
  if (typeof dataUri !== 'string' || !dataUri.startsWith('data:image/')) throw new Error('That file is not a photo.');
  if (dataUri.length > MAX_PHOTO_BYTES) {
    const e = new Error('That photo is too big. Try a smaller one, or crop it closer.');
    e.code = 'photo-too-big';
    throw e;
  }
  await updateDoc(doc(db, 'cadets', uid), { profilePhotoUrl: dataUri, updatedAt: serverTimestamp() });
  await syncLeaderboardProfile(uid);
  return dataUri;
}

// ─── Battalion ─────────────────────────────────────────────────────────────

/** Is this access key real and turned on? */
export async function validateBattalionCode(code) {
  return access.checkKey(code);
}

// ─── Access keys and first-time setup (see ./access.js) ───────────────────

/** True on a fresh database: the next person to finish setup becomes admin. */
export async function needsOwnerSetup() { return access.needsOwner(); }
/** First sign-in only (needs the reset script's setup code): create your admin profile and the first access key. Returns the key. */
export async function claimOwner(uid, profile, setupCode, firstKey) { return access.claimOwner(uid, profile, setupCode, firstKey); }
/** Admin: every access key, as { key, active, label }. */
export async function listAccessKeys() { return access.listKeys(); }
/** Admin: make a new access key (random, or customKey if given). Returns it. Throws code 'key-invalid' or 'key-taken'. */
export async function createAccessKey(label, customKey) { return access.createKey(label, auth.currentUser?.uid, customKey); }
/** Admin: turn a key off (or back on). People who already joined keep access. */
export async function setAccessKeyActive(key, active) { return access.setKeyActive(key, active); }
/** Admin: delete an access key. */
export async function deleteAccessKey(key) { return access.deleteKey(key); }

// ─── Admin: one-time upgrade ───────────────────────────────────────────────

/**
 * Admin: one-time upgrade. Wipes old secrets from config and gives every cadet
 * a public profile, board entries and a Cadet Challenge board entry. Scores
 * don't change. Safe to run again. Returns { migrated }.
 */
export async function runMigrationV2() {
  return scoring.migrate();
}

/** Admin: make another cadet an admin, or remove their admin access. */
export async function setCadetAdmin(uid, isAdmin) {
  await updateDoc(doc(db, 'cadets', uid), { isAdmin: isAdmin === true });
}
