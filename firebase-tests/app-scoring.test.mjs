// Firestore rules + app-side scoring (src/firebase/scoring.js) on the emulator.
// Run: npm test   (needs Java for the Firestore emulator)
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, getDocs, deleteDoc, collection, increment, deleteField } from 'firebase/firestore';
import { makeScoring } from './.build/firebase/scoring.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const env = await initializeTestEnvironment({
  projectId: 'demo-lancer',
  firestore: { rules: fs.readFileSync(new URL('../src/firebase/firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});
let passed = 0;
async function t(name, fn) { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '-', e.message); process.exitCode = 1; } }
async function seed(fn) { await env.withSecurityRulesDisabled(async ctx => { await fn(ctx.firestore()); }); }
async function readAs(path) { let v; await env.withSecurityRulesDisabled(async ctx => { const s = await getDoc(doc(ctx.firestore(), path)); v = s.exists() ? s.data() : null; }); return v; }
const DAY = 86400000;

const base = { nickname: 'Ace', fullName: 'A B', gender: 'Male', age: 16, jrotcRank: 'C/PVT', company: 'Alpha',
  specialTeams: [], battalionCode: 'LANCER', profileComplete: true, isAdmin: false, lancerScore: 0, tier: 1, badges: [] };
await seed(async db => {
  await setDoc(doc(db, 'battalion/LANCER'), { active: true });
  await setDoc(doc(db, 'cadets/alice'), { ...base, createdAt: new Date() });
  await setDoc(doc(db, 'cadets/bob'), { ...base, nickname: 'Bob', createdAt: new Date() });
  await setDoc(doc(db, 'cadets/old'), { ...base, nickname: 'Old', lancerScore: 5000, tier: 3, totalSessions: 40, createdAt: new Date(Date.now() - 60 * DAY), lastSessionAt: new Date(Date.now() - 10 * DAY) });
  await setDoc(doc(db, 'cadets/boss'), { ...base, nickname: 'Boss', isAdmin: true, createdAt: new Date() });
  await setDoc(doc(db, 'admin/config'), { announcement: 'hi', anthropicApiKey: 'sk-old', adminPassword: 'pw' });
  await setDoc(doc(db, 'challenges/c1'), { title: 'Bonus', bonusPoints: 100, active: true });
  await setDoc(doc(db, 'groupChallenges/g1'), { title: 'Reps', type: 'pushup_reps', target: 10, current: 0, active: true, bonusPoints: 25, createdAt: new Date() });
  await setDoc(doc(db, 'groupChallenges/g1/members/alice'), { uid: 'alice', status: 'invited', total: 0 });
});
const ctx = uid => env.authenticatedContext(uid).firestore();
const alice = ctx('alice'), bob = ctx('bob'), boss = ctx('boss'), stranger = ctx('stranger');
const A = makeScoring(alice, () => 'alice');
const O = makeScoring(ctx('old'), () => 'old');
const BOSS = makeScoring(boss, () => 'boss');
let n = 0; const sid = () => `test-session-${++n}-${Date.now()}`;

// ── Rules ──
await t('cadet cannot make themselves admin', () => assertFails(updateDoc(doc(alice, 'cadets/alice'), { isAdmin: true })));
await t('cadet cannot grant themselves ribbons', () => assertFails(updateDoc(doc(alice, 'cadets/alice'), { ribbons: ['x'] })));
await t('cadet can edit their profile', () => assertSucceeds(updateDoc(doc(alice, 'cadets/alice'), { nickname: 'Ace2', goals: { pushup: 50 } })));
await t('a small profile photo saves', () => assertSucceeds(updateDoc(doc(alice, 'cadets/alice'), { profilePhotoUrl: 'data:image/jpeg;base64,' + 'A'.repeat(50000) })));
await t('a huge profile photo is refused', () => assertFails(updateDoc(doc(alice, 'cadets/alice'), { profilePhotoUrl: 'data:image/jpeg;base64,' + 'A'.repeat(500000) })));
await t('cadet cannot edit another cadet', () => assertFails(updateDoc(doc(alice, 'cadets/bob'), { nickname: 'lol' })));
await t('cadet cannot read another cadet doc', () => assertFails(getDoc(doc(alice, 'cadets/bob'))));
await t('stranger (no profile) cannot read config', () => assertFails(getDoc(doc(stranger, 'admin/config'))));
await t('member can read config', () => assertSucceeds(getDoc(doc(alice, 'admin/config'))));
await t('member cannot post an announcement', () => assertFails(setDoc(doc(alice, 'admin/config'), { announcement: 'x' }, { merge: true })));
await t('admin cannot store an API key in config', () => assertFails(setDoc(doc(boss, 'admin/config'), { anthropicApiKey: 'sk-x' }, { merge: true })));
await t('admin save also wipes old secrets', async () => {
  await assertFails(updateDoc(doc(boss, 'admin/config'), { announcement: 'PT Friday' }));
  await assertSucceeds(setDoc(doc(boss, 'admin/config'), { announcement: 'PT Friday', anthropicApiKey: deleteField(), adminPassword: deleteField() }, { merge: true }));
});
await t('session score over 200 is refused', () => assertFails(setDoc(doc(alice, 'scores/alice/sessions/x1'), { type: 'pushup', score: 500 })));
await t('cannot save a session for someone else', () => assertFails(setDoc(doc(alice, 'scores/bob/sessions/x2'), { type: 'pushup', score: 50 })));
await t('cannot write someone else\'s board entry', () => assertFails(setDoc(doc(alice, 'leaderboard/overall/entries/bob'), { uid: 'bob', score: 1 })));
await t('cannot write a huge board score', () => assertFails(setDoc(doc(alice, 'leaderboard/overall/entries/alice'), { uid: 'alice', score: 99999999 })));
await t('cadets cannot write the Cadet Challenge board', () => assertFails(setDoc(doc(alice, 'leaderboard/cc/entries/alice'), { uid: 'alice', score: 1 })));
await t('cannot write someone else\'s public profile', () => assertFails(setDoc(doc(alice, 'publicProfiles/bob'), { nickname: 'x' })));
await t('battalion codes cannot be listed', () => assertFails(getDocs(collection(stranger, 'battalion'))));
await t('signup needs a real battalion code', () => assertFails(setDoc(doc(stranger, 'cadets/stranger'), { ...base, battalionCode: 'NOPE' })));
await t('signup cannot start as admin', () => assertFails(setDoc(doc(stranger, 'cadets/stranger'), { ...base, isAdmin: true })));
await t('signup cannot start with points', () => assertFails(setDoc(doc(stranger, 'cadets/stranger'), { ...base, lancerScore: 900 })));
await t('signup with a valid code works', () => assertSucceeds(setDoc(doc(stranger, 'cadets/stranger'), { ...base, battalionCode: 'lancer' })));
await t('member cannot rename a group goal', () => assertFails(updateDoc(doc(alice, 'groupChallenges/g1'), { title: 'mine' })));
await t('member cannot edit stats beyond totals', () => assertFails(setDoc(doc(alice, 'admin/stats'), { foo: 1 }, { merge: true })));
await t('cadet can accept their invite', () => assertSucceeds(updateDoc(doc(alice, 'groupChallenges/g1/members/alice'), { status: 'active', joinedAt: new Date() })));
await t('cadet cannot touch another member row', () => assertFails(updateDoc(doc(bob, 'groupChallenges/g1/members/alice'), { total: 5 })));

// ── Saving sessions ──
let first;
await t('submitSession saves a push-up session and updates everything', async () => {
  first = sid();
  const r = await A.submitSession({ type: 'pushup', pushupReps: 40, sessionId: first });
  assert.equal(r.duplicate, false);
  assert.ok(r.score > 0);
  const c = await readAs('cadets/alice');
  assert.equal(c.lancerScore, r.score);
  assert.equal(c.totalSessions, 1);
  assert.equal(c.bestPushupReps, 40);
  assert.equal(c.streak, 1);
  assert.equal(c.pointsVersion, 2);
  assert.equal((await readAs('leaderboard/pushups/entries/alice')).score, r.score);
  // 'overall' is the Fitness Rating (sum of best event scores), here just the push-up score.
  assert.equal((await readAs('leaderboard/overall/entries/alice')).score, r.score);
  const pub = await readAs('publicProfiles/alice');
  assert.equal(pub.nickname, 'Ace2'); assert.equal(pub.age, undefined); assert.equal(pub.goals, undefined);
  assert.equal((await readAs('admin/stats')).totalSessions, 1);
  assert.equal((await readAs('groupChallenges/g1')).current, 40);
  assert.equal((await readAs('groupChallenges/g1/members/alice')).total, 40);
});
await t('sending the same session twice counts once', async () => {
  const before = (await readAs('cadets/alice')).lancerScore;
  const r = await A.submitSession({ type: 'pushup', pushupReps: 40, sessionId: first });
  assert.equal(r.duplicate, true);
  assert.equal((await readAs('cadets/alice')).lancerScore, before);
});
await t('impossible mile time is refused', async () => {
  await assert.rejects(A.submitSession({ type: 'mile', mileSeconds: 100, sessionId: sid() }), /faster/);
});
await t('too-short sessions are refused and not saved', async () => {
  const before = (await readAs('cadets/alice')).totalSessions;
  await assert.rejects(A.submitSession({ type: 'pushup', pushupReps: 0, sessionId: sid() }), e => e.code === 'too-short');
  await assert.rejects(A.submitSession({ type: 'plank', plankSeconds: 3, sessionId: sid() }), e => e.code === 'too-short');
  assert.equal((await readAs('cadets/alice')).totalSessions, before);
});
await t('plank and mile sessions save', async () => {
  const p = await A.submitSession({ type: 'plank', plankSeconds: 120, plankWarnings: 0, sessionId: sid() });
  const m = await A.submitSession({ type: 'mile', mileSeconds: 480, lapSplits: [120, 120, 120, 120], sessionId: sid() });
  const c = await readAs('cadets/alice');
  assert.equal(c.bestPlankSeconds, 120); assert.equal(c.bestMileSeconds, 480); assert.equal(c.totalSessions, 3);
  assert.ok(p.score > 0 && m.score > 0);
});
await t('after 8 push-up sessions in a day, more earn no points', async () => {
  for (let i = 0; i < 7; i++) await A.submitSession({ type: 'pushup', pushupReps: 10, sessionId: sid() });
  const before = (await readAs('cadets/alice')).lancerScore;
  const r = await A.submitSession({ type: 'pushup', pushupReps: 30, sessionId: sid() });
  assert.equal(r.scoreForRanking, 0); assert.ok(r.score > 0);
  assert.equal((await readAs('cadets/alice')).lancerScore, before);
});
await t('deleting a session takes its points back', async () => {
  const before = await readAs('cadets/alice');
  const s = await readAs(`scores/alice/sessions/${first}`);
  await A.deleteSession('alice', first);
  const after = await readAs('cadets/alice');
  assert.equal(after.lancerScore, before.lancerScore - s.scoreForRanking);
  assert.equal(after.totalSessions, before.totalSessions - 1);
  assert.ok((await readAs('leaderboard/overall/entries/alice')).score >= 0);
});
await t('a bonus challenge pays once', async () => {
  const before = (await readAs('cadets/alice')).lancerScore;
  assert.equal(await A.claimChallenge('c1'), true);
  assert.equal(await A.claimChallenge('c1'), false);
  assert.equal((await readAs('cadets/alice')).lancerScore, before + 100);
});
await t('group goal bonus pays once when the goal is met', async () => {
  const before = (await readAs('cadets/alice')).lancerScore;
  assert.equal(await A.claimGroupChallengeBonus('g1'), true);
  assert.equal(await A.claimGroupChallengeBonus('g1'), false);
  assert.equal((await readAs('cadets/alice')).lancerScore, before + 25);
});

// ── Old accounts, decay, admin ──
await t('an old account keeps its score through the upgrade and a new session', async () => {
  await O.ensureUpgraded('old');
  const c = await readAs('cadets/old');
  assert.equal(c.lancerScore, 5000); assert.equal(c.scoreAdjust, 5000);
});
await t('rank decay takes 5% after 7 idle days, once a week', async () => {
  const r = await O.applyRankDecay('old');
  assert.equal(r.decayed, true); assert.equal(r.amount, 250);
  assert.equal((await O.applyRankDecay('old')).decayed, false);
  const c = await readAs('cadets/old');
  assert.equal(c.lancerScore, 4750);
  await O.submitSession({ type: 'pushup', pushupReps: 20, sessionId: sid() });
  await O.recompute('old');
  const s = (await readAs('cadets/old'));
  assert.equal(s.lancerScore, 4750 + (await (async () => { let v = 0; await env.withSecurityRulesDisabled(async x => { (await getDocs(collection(x.firestore(), 'scores/old/sessions'))).forEach(d => v += d.data().scoreForRanking); }); return v; })()));
});
await t('admin can fix a session score and totals follow', async () => {
  let id; await env.withSecurityRulesDisabled(async x => { const q = await getDocs(collection(x.firestore(), 'scores/alice/sessions')); id = q.docs.find(d => d.data().type === 'plank').id; });
  const before = await readAs('cadets/alice');
  const s = await readAs(`scores/alice/sessions/${id}`);
  await BOSS.updateSessionScore('alice', id, s.score + 10);
  assert.equal((await readAs('cadets/alice')).lancerScore, before.lancerScore + 10);
});
await t('cadet cannot edit their own saved session', async () => {
  let id; await env.withSecurityRulesDisabled(async x => { id = (await getDocs(collection(x.firestore(), 'scores/alice/sessions'))).docs[0].id; });
  await assertFails(updateDoc(doc(alice, `scores/alice/sessions/${id}`), { score: 200 }));
});
await t('admin upgrade wipes secrets and builds public profiles', async () => {
  await seed(db => setDoc(doc(db, 'admin/config'), { adminPassword: 'again' }, { merge: true }));
  const r = await BOSS.migrate();
  assert.ok(r.migrated >= 4);
  const cfg = await readAs('admin/config');
  assert.equal(cfg.adminPassword, undefined); assert.equal(cfg.anthropicApiKey, undefined);
  assert.ok(await readAs('publicProfiles/bob'));
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
await env.cleanup();
process.exit(process.exitCode || 0);
