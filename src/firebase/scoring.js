// Everything that changes points, rank, badges, streaks, leaderboards and
// battalion totals. It runs in the app (no Cloud Functions), in Firestore
// transactions so a session and everything it updates land together.
//
// makeScoring(db, currentUid) is a factory so tests can pass an emulator db.

import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, orderBy, limit,
  runTransaction, writeBatch, increment, arrayUnion, arrayRemove, deleteField, serverTimestamp,
} from 'firebase/firestore';
import {
  scoreSession, nextStreak, bestsFromSessions, lancerScoreFrom, computeProgress, tierFromCadet,
  boardScores, leaderboardProfileOf, publicProfileOf, decayAmount, ccAverage, dayKey, toDate, fmtSecs,
  DAILY_CAP_PER_EVENT, BOARDS, IRON_THRESHOLD, RuleError, tooShortReason,
} from '../utils/progressRules';

const SESSION_ID = /^[A-Za-z0-9_-]{8,64}$/;
const IRON = { Male: { badge: 'ironman_badge', key: 'ironManHolder' }, Female: { badge: 'ironwoman_badge', key: 'ironWomanHolder' } };

export function makeScoring(db, currentUid) {
  const cadetRef = uid => doc(db, 'cadets', uid);
  const sessionsCol = uid => collection(db, 'scores', uid, 'sessions');

  function me() {
    const uid = currentUid();
    if (!uid) { const e = new Error('Sign in first.'); e.code = 'unauthenticated'; throw e; }
    return uid;
  }

  function writeBoards(tx, uid, cadet, scoreChanged) {
    const scores = boardScores(cadet);
    for (const board of BOARDS) {
      const data = { uid, ...leaderboardProfileOf(cadet), score: scores[board] };
      if (scoreChanged) data.updatedAt = serverTimestamp();
      tx.set(doc(db, 'leaderboard', board, 'entries', uid), data, { merge: true });
    }
  }

  function writePublic(tx, uid, cadet) {
    tx.set(doc(db, 'publicProfiles', uid), publicProfileOf(cadet));
  }

  async function allSessions(uid) {
    const snap = await getDocs(sessionsCol(uid));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  /**
   * Older accounts kept their score as a plain number. Record the gap between
   * it and what the sessions add up to, once, so recalculating never changes
   * anyone's score.
   */
  async function ensureUpgraded(uid) {
    const snap = await getDoc(cadetRef(uid));
    if (!snap.exists() || snap.data().pointsVersion === 2) return;
    const sessions = await allSessions(uid);
    await runTransaction(db, async tx => {
      const s = await tx.get(cadetRef(uid));
      const c = s.data();
      if (!c || c.pointsVersion === 2) return;
      const base = lancerScoreFrom(sessions, { ...c, scoreAdjust: 0 });
      const last = toDate(c.lastSessionAt);
      tx.update(cadetRef(uid), {
        pointsVersion: 2,
        scoreAdjust: (c.lancerScore || 0) - base,
        decayTotal: c.decayTotal || 0,
        ...(last && !c.lastSessionDay ? { lastSessionDay: dayKey(last) } : {}),
      });
      writePublic(tx, uid, c);
    });
  }

  /**
   * Save a PT session for the signed-in cadet. Same input and result as before:
   * input { type, pushupReps | plankSeconds, plankWarnings | mileSeconds, mileIncomplete, lapSplits, sessionId }
   * result { sessionId, duplicate, score, scoreForRanking, isNewPB, lancerScore, oldTier, newTier, newBadges, streak }
   */
  async function submitSession(input) {
    const uid = me();
    const sessionId = input?.sessionId;
    if (!SESSION_ID.test(sessionId || '')) throw new RuleError('Bad session id.');
    const short = tooShortReason(input);
    if (short) throw new RuleError(short, 'too-short');
    await ensureUpgraded(uid);

    // Reads that need queries happen before the transaction (web transactions read docs only).
    const [prior, goalsSnap] = await Promise.all([
      allSessions(uid),
      getDocs(query(collection(db, 'groupChallenges'), where('active', '==', true))),
    ]);
    const priorOthers = prior.filter(s => s.id !== sessionId);

    const result = await runTransaction(db, async tx => {
      const sessionRef = doc(db, 'scores', uid, 'sessions', sessionId);
      const [cadetSnap, existing] = [await tx.get(cadetRef(uid)), await tx.get(sessionRef)];
      if (!cadetSnap.exists()) throw new RuleError('Finish your profile first.');
      if (existing.exists()) {
        const r = existing.data().result;
        return { ...(r || { sessionId, score: existing.data().score || 0 }), duplicate: true };
      }
      const memberSnaps = [];
      for (const g of goalsSnap.docs) memberSnaps.push(await tx.get(doc(db, 'groupChallenges', g.id, 'members', uid)));

      const before = cadetSnap.data();
      const scored = scoreSession(input, before.gender);
      const now = new Date();
      const today = dayKey(now);

      const sameTypeToday = priorOthers.filter(s =>
        s.type === scored.type && (s.dayKey || dayKey(toDate(s.createdAt) || now)) === today).length;
      const scoreForRanking = sameTypeToday < DAILY_CAP_PER_EVENT ? scored.score : 0;
      const session = { type: scored.type, ...scored.fields, score: scored.score, scoreForRanking,
        gender: before.gender || 'Male', dayKey: today, createdAt: now,
        // Set when this event was part of a fitness test (src/fitnessTest).
        ...(SESSION_ID.test(input.fitnessTestId || '')
          ? { fitnessTestId: input.fitnessTestId, fitnessTestOfficial: input.fitnessTestOfficial !== false } : {}) };

      // Personal bests
      const updates = {};
      let isNewPB = false;
      if (scored.type === 'pushup' && scored.fields.pushupReps > (before.bestPushupReps || 0)) {
        Object.assign(updates, { bestPushupReps: scored.fields.pushupReps, bestPushupScore: scored.score });
        isNewPB = scored.score > (before.bestPushupScore || 0);
      }
      if (scored.type === 'plank' && scored.fields.plankSeconds > (before.bestPlankSeconds || 0)) {
        const s = scored.fields.plankSeconds;
        Object.assign(updates, { bestPlankSeconds: s, bestPlankScore: scored.score, bestPlankDisplay: fmtSecs(s) });
        isNewPB = scored.score > (before.bestPlankScore || 0);
      }
      if (scored.type === 'mile' && !scored.fields.mileIncomplete) {
        const s = scored.fields.mileSeconds;
        if (s > 0 && s < (before.bestMileSeconds || Infinity)) {
          Object.assign(updates, { bestMileSeconds: s, bestMileScore: scored.score, bestMileDisplay: fmtSecs(s) });
          isNewPB = scored.score > (before.bestMileScore || 0);
        }
      }

      const lastDay = before.lastSessionDay || (toDate(before.lastSessionAt) ? dayKey(toDate(before.lastSessionAt)) : null);
      const streak = nextStreak(lastDay, today, before.streak || 0);
      Object.assign(updates, {
        lancerScore: Math.max(0, (before.lancerScore || 0) + scoreForRanking),
        totalSessions: priorOthers.length + 1,
        streak,
        longestStreak: Math.max(streak, before.longestStreak || 0),
        lastSessionAt: now,
        lastSessionDay: today,
        decayStreak: 0,
      });

      const sessions = [{ ...session }, ...priorOthers.map(s => ({ ...s, createdAt: toDate(s.createdAt) || now }))]
        .sort((a, b) => b.createdAt - a.createdAt);
      const after = { ...before, ...updates };
      const { tier, newBadges } = computeProgress({ cadet: after, before, session, sessions });
      updates.tier = tier;
      updates.updatedAt = serverTimestamp();
      if (newBadges.length) updates.badges = arrayUnion(...newBadges);

      const result = {
        sessionId, duplicate: false, score: scored.score, scoreForRanking, isNewPB,
        lancerScore: updates.lancerScore, oldTier: before.tier || 1, newTier: tier, newBadges, streak,
      };
      const final = { ...after, tier, badges: [...new Set([...(before.badges || []), ...newBadges])] };
      result.fitnessRating = boardScores(final).overall;

      tx.set(sessionRef, { ...session, result });
      tx.update(cadetRef(uid), updates);
      writeBoards(tx, uid, final, true);
      writePublic(tx, uid, final);

      // Group goals: only accepted members contribute.
      goalsSnap.docs.forEach((g, i) => {
        const m = memberSnaps[i];
        if (!m.exists() || m.data().status !== 'active') return;
        const type = g.data().type;
        let amount = 0;
        if (type === 'pushup_reps' && scored.type === 'pushup') amount = scored.goalAmount;
        if (type === 'plank_seconds' && scored.type === 'plank') amount = scored.goalAmount;
        if (type === 'mile_run' && scored.type === 'mile') amount = scored.goalAmount;
        if (type === 'any_session') amount = 1;
        if (amount <= 0) return;
        tx.update(g.ref, { current: increment(amount), updatedAt: serverTimestamp() });
        tx.update(m.ref, { total: increment(amount), updatedAt: serverTimestamp() });
      });

      tx.set(doc(db, 'admin', 'stats'), {
        totalPTMinutes: increment(Math.max(1, Math.round(scored.durationSeconds / 60))),
        totalSessions: increment(1),
      }, { merge: true });
      return result;
    });

    if (!result.duplicate && (result.fitnessRating || 0) >= IRON_THRESHOLD) await claimIronIfTop(uid).catch(() => {});
    return result;
  }

  /** Rebuild a cadet's totals from their sessions (after a delete or an edit). */
  async function recompute(uid) {
    const sessions = await allSessions(uid);
    await runTransaction(db, async tx => {
      const snap = await tx.get(cadetRef(uid));
      if (!snap.exists()) return;
      const c = snap.data();
      const bests = bestsFromSessions(sessions);
      let last = null;
      for (const s of sessions) { const t = toDate(s.createdAt); if (t && (!last || t > last)) last = t; }
      const next = { ...c, ...bests, totalSessions: sessions.length, lancerScore: lancerScoreFrom(sessions, c) };
      next.tier = tierFromCadet(next);
      tx.update(cadetRef(uid), {
        ...bests, totalSessions: next.totalSessions, lancerScore: next.lancerScore, tier: next.tier,
        lastSessionAt: last, lastSessionDay: last ? dayKey(last) : null, updatedAt: serverTimestamp(),
      });
      writeBoards(tx, uid, next, true);
      writePublic(tx, uid, next);
    });
  }

  async function deleteSession(uid, sessionId) {
    await ensureUpgraded(uid);
    await deleteDoc(doc(db, 'scores', uid, 'sessions', sessionId));
    await recompute(uid);
  }

  /** Admin: change a session's points. A session over the daily cap stays worth 0. */
  async function updateSessionScore(uid, sessionId, score) {
    const n = Math.round(Number(score));
    if (!(n >= 0 && n <= 200)) throw new RuleError('Score must be 0 to 200.');
    await ensureUpgraded(uid);
    const ref = doc(db, 'scores', uid, 'sessions', sessionId);
    const s = (await getDoc(ref)).data();
    if (!s) throw new RuleError('No such session.');
    const field = { pushup: 'pushupScore', plank: 'plankScore', mile: 'mileScore' }[s.type];
    const counts = s.scoreForRanking === undefined || s.scoreForRanking > 0;
    await updateDoc(ref, { score: n, ...(field ? { [field]: n } : {}), scoreForRanking: counts ? n : 0 });
    await recompute(uid);
  }

  /** Claim an admin bonus challenge once. Returns true if awarded. */
  async function claimChallenge(challengeId) {
    const uid = me();
    await ensureUpgraded(uid);
    return runTransaction(db, async tx => {
      const [cSnap, chSnap] = [await tx.get(cadetRef(uid)), await tx.get(doc(db, 'challenges', challengeId))];
      if (!cSnap.exists() || !chSnap.exists() || chSnap.data().active === false) return false;
      const c = cSnap.data();
      if ((c.completedChallenges || []).includes(challengeId)) return false;
      const points = Math.max(0, Math.min(10000, Number(chSnap.data().bonusPoints) || 0));
      const next = { ...c, lancerScore: (c.lancerScore || 0) + points, challengeBonus: (c.challengeBonus || 0) + points };
      tx.update(cadetRef(uid), {
        completedChallenges: arrayUnion(challengeId),
        lancerScore: next.lancerScore, challengeBonus: next.challengeBonus, updatedAt: serverTimestamp(),
      });
      writeBoards(tx, uid, next, points > 0);
      writePublic(tx, uid, next);
      return true;
    });
  }

  /** Claim the bonus of a finished group goal you're an active member of. Returns true if awarded. */
  async function claimGroupChallengeBonus(challengeId) {
    const uid = me();
    await ensureUpgraded(uid);
    return runTransaction(db, async tx => {
      const memberRef = doc(db, 'groupChallenges', challengeId, 'members', uid);
      const [cSnap, gSnap, mSnap] = [await tx.get(cadetRef(uid)), await tx.get(doc(db, 'groupChallenges', challengeId)), await tx.get(memberRef)];
      if (!cSnap.exists() || !gSnap.exists() || !mSnap.exists()) return false;
      if (mSnap.data().status !== 'active' || mSnap.data().bonusClaimed) return false;
      const g = gSnap.data();
      if ((g.current || 0) < (g.target || 1)) return false;
      const points = Math.max(0, Math.min(10000, Number(g.bonusPoints) || 0));
      if (points <= 0) return false;
      const c = cSnap.data();
      const next = { ...c, lancerScore: (c.lancerScore || 0) + points, challengeBonus: (c.challengeBonus || 0) + points };
      tx.update(memberRef, { bonusClaimed: true, updatedAt: serverTimestamp() });
      tx.update(cadetRef(uid), { lancerScore: next.lancerScore, challengeBonus: next.challengeBonus, updatedAt: serverTimestamp() });
      writeBoards(tx, uid, next, true);
      writePublic(tx, uid, next);
      return true;
    });
  }

  /** 5% rank decay after 7 idle days, weekly, at most 3 in a row, never when injured. Runs at sign-in. */
  async function applyRankDecay(uid) {
    await ensureUpgraded(uid);
    return runTransaction(db, async tx => {
      const snap = await tx.get(cadetRef(uid));
      if (!snap.exists()) return { decayed: false };
      const c = snap.data();
      const amount = decayAmount(c, new Date());
      if (amount <= 0) return { decayed: false };
      const next = { ...c, lancerScore: Math.max(0, c.lancerScore - amount) };
      tx.update(cadetRef(uid), {
        lancerScore: next.lancerScore, decayTotal: (c.decayTotal || 0) + amount,
        lastDecayAt: new Date(), decayStreak: (c.decayStreak || 0) + 1,
      });
      writeBoards(tx, uid, next, false);
      writePublic(tx, uid, next);
      return { decayed: true, amount };
    });
  }

  /** Iron badge: take it if you're #1 of your gender with 300k+. */
  async function claimIronIfTop(uid) {
    const top = await getDocs(query(collection(db, 'leaderboard', 'overall', 'entries'), orderBy('score', 'desc'), limit(50)));
    const c = (await getDoc(cadetRef(uid))).data();
    const iron = IRON[c?.gender === 'Female' ? 'Female' : 'Male'];
    const first = top.docs.map(d => ({ id: d.id, ...d.data() }))
      .find(e => e.gender === (c?.gender || 'Male') && !e.injured && (e.score || 0) >= IRON_THRESHOLD);
    if (first?.id !== uid) return;
    const batch = writeBatch(db);
    batch.update(cadetRef(uid), { badges: arrayUnion(iron.badge), tier: 10 });
    batch.set(doc(db, 'admin', 'config'), { [iron.key]: uid }, { merge: true });
    await batch.commit();
  }

  /** Give the Iron badge back if someone else now holds it (runs at sign-in). */
  async function checkIronHolder(uid) {
    const c = (await getDoc(cadetRef(uid))).data();
    if (!c) return;
    const iron = IRON[c.gender === 'Female' ? 'Female' : 'Male'];
    if (!(c.badges || []).includes(iron.badge)) return;
    const holder = (await getDoc(doc(db, 'admin', 'config'))).data()?.[iron.key];
    if (holder === uid) return;
    const rest = { ...c, badges: (c.badges || []).filter(b => b !== iron.badge) };
    await updateDoc(cadetRef(uid), { badges: arrayRemove(iron.badge), tier: Math.min(9, tierFromCadet(rest)) });
  }

  /** Copy your profile to publicProfiles and the leaderboards (after you edit it). */
  async function syncMyProfile(uid) {
    await runTransaction(db, async tx => {
      const snap = await tx.get(cadetRef(uid));
      if (!snap.exists()) return;
      const c = snap.data();
      writePublic(tx, uid, c);
      if ((c.totalSessions || 0) > 0) writeBoards(tx, uid, c, false);
    });
  }

  /** Admin: Cadet Challenge board entry from the cadet's latest CC test. */
  async function writeCCBoard(uid) {
    const [cSnap, latest] = await Promise.all([
      getDoc(cadetRef(uid)),
      getDocs(query(collection(db, 'cadetChallenge', uid, 'sessions'), orderBy('createdAt', 'desc'), limit(1))),
    ]);
    const ref = doc(db, 'leaderboard', 'cc', 'entries', uid);
    const avg = latest.empty ? null : ccAverage(latest.docs[0].data());
    if (!cSnap.exists() || !avg) { await deleteDoc(ref); return; }
    const s = latest.docs[0].data();
    await setDoc(ref, { uid, ...leaderboardProfileOf(cSnap.data()), ...avg, season: s.season || '', year: s.year || '', updatedAt: serverTimestamp() });
  }

  /**
   * Admin, one time: wipe old secrets from config and give every cadet a
   * public profile, board entries and a Cadet Challenge board entry.
   */
  async function migrate() {
    await setDoc(doc(db, 'admin', 'config'), { anthropicApiKey: deleteField(), adminPassword: deleteField() }, { merge: true });
    const cadets = await getDocs(collection(db, 'cadets'));
    let migrated = 0;
    for (const d of cadets.docs) {
      await ensureUpgraded(d.id);
      await syncMyProfile(d.id);
      await writeCCBoard(d.id).catch(() => {});
      migrated++;
    }
    return { migrated };
  }

  return {
    submitSession, deleteSession, updateSessionScore, recompute, claimChallenge, claimGroupChallengeBonus,
    applyRankDecay, checkIronHolder, syncMyProfile, writeCCBoard, ensureUpgraded, migrate,
  };
}
