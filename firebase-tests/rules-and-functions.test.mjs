import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { getFirestore as getClientDb, connectFirestoreEmulator, doc as cdoc, getDoc as cget } from 'firebase/firestore';
import { doc, setDoc, updateDoc, getDoc, deleteDoc } from 'firebase/firestore';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const PROJECT = 'demo-lancer';
const env = await initializeTestEnvironment({
  projectId: PROJECT,
  firestore: { rules: fs.readFileSync(new URL('../src/firebase/firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});
let passed = 0;
async function t(name, fn) { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, e.message); process.exitCode = 1; } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function seed(fn) { await env.withSecurityRulesDisabled(async ctx => fn(ctx.firestore())); }

const base = { nickname: 'Ace', fullName: 'A B', gender: 'Male', age: 16, jrotcRank: 'C/PVT', company: 'Alpha',
  specialTeams: [], battalionCode: 'LANCER', profileComplete: true, isAdmin: false, lancerScore: 0, tier: 1, badges: [] };
await seed(async db => {
  await setDoc(doc(db, 'battalion/LANCER'), { ok: true });
  await setDoc(doc(db, 'cadets/alice'), { ...base });
  await setDoc(doc(db, 'cadets/boss'), { ...base, nickname: 'Boss', isAdmin: true });
  await setDoc(doc(db, 'admin/config'), { announcement: 'hi', anthropicApiKey: 'sk-old', adminPassword: 'pw' });
  await setDoc(doc(db, 'groupChallenges/g1'), { type: 'pushup_reps', target: 10, current: 0, active: true, bonusPoints: 25, createdAt: new Date() });
  await setDoc(doc(db, 'groupChallenges/g1/members/alice'), { uid: 'alice', status: 'invited', total: 0 });
});
const alice = env.authenticatedContext('alice').firestore();
const boss = env.authenticatedContext('boss').firestore();
const stranger = env.authenticatedContext('stranger').firestore();

// ── Rules ──
await t('cadet cannot make themselves admin', () => assertFails(updateDoc(doc(alice, 'cadets/alice'), { isAdmin: true })));
await t('cadet cannot set their own score', () => assertFails(updateDoc(doc(alice, 'cadets/alice'), { lancerScore: 999999 })));
await t('cadet cannot grant badges', () => assertFails(updateDoc(doc(alice, 'cadets/alice'), { badges: ['century'] })));
await t('cadet can edit nickname and goals', () => assertSucceeds(updateDoc(doc(alice, 'cadets/alice'), { nickname: 'Ace2', goals: { pushup: 50 } })));
await t('cadet cannot read another cadet doc', () => assertFails(getDoc(doc(alice, 'cadets/boss'))));
await t('stranger (no profile) cannot read config', () => assertFails(getDoc(doc(stranger, 'admin/config'))));
await t('member can read config', () => assertSucceeds(getDoc(doc(alice, 'admin/config'))));
await t('admin cannot store an API key in config', () => assertFails(setDoc(doc(boss, 'admin/config'), { anthropicApiKey: 'sk-x' }, { merge: true })));
await t('admin save from the app also wipes old secrets', async () => {
  const { deleteField } = await import('firebase/firestore');
  await assertFails(updateDoc(doc(boss, 'admin/config'), { announcement: 'PT Friday' }));
  await assertSucceeds(setDoc(doc(boss, 'admin/config'), { announcement: 'PT Friday', anthropicApiKey: deleteField(), adminPassword: deleteField() }, { merge: true }));
  await assertSucceeds(updateDoc(doc(boss, 'admin/config'), { announcement: 'PT Monday' }));
});
await t('nobody writes leaderboards from the app', () => assertFails(setDoc(doc(alice, 'leaderboard/overall/entries/alice'), { score: 1 })));
await t('nobody writes sessions from the app', () => assertFails(setDoc(doc(alice, 'scores/alice/sessions/x'), { score: 120 })));
await t('battalion codes cannot be listed', async () => {
  const { collection, getDocs } = await import('firebase/firestore');
  await assertFails(getDocs(collection(stranger, 'battalion')));
});
await t('signup needs a real battalion code', () => assertFails(setDoc(doc(stranger, 'cadets/stranger'), { ...base, battalionCode: 'NOPE' })));
await t('signup cannot start as admin', () => assertFails(setDoc(doc(stranger, 'cadets/stranger'), { ...base, isAdmin: true })));
await t('signup with a valid code works', () => assertSucceeds(setDoc(doc(stranger, 'cadets/stranger'), { ...base, battalionCode: 'lancer' })));
await t('cadet cannot edit a group goal total', () => assertFails(updateDoc(doc(alice, 'groupChallenges/g1'), { current: 9999 })));
await t('cadet cannot inflate their member total', () => assertFails(updateDoc(doc(alice, 'groupChallenges/g1/members/alice'), { total: 500 })));
await t('cadet can accept their invite', () => assertSucceeds(updateDoc(doc(alice, 'groupChallenges/g1/members/alice'), { status: 'active', joinedAt: new Date() })));
await t('admin cannot hand-edit points', () => assertFails(updateDoc(doc(boss, 'cadets/alice'), { lancerScore: 5 })));
await t('admin can grant a badge', () => assertSucceeds(updateDoc(doc(boss, 'cadets/alice'), { badges: ['battalion_staff'] })));

// ── Functions (real callables against the emulators) ──
const app = initializeApp({ projectId: PROJECT, apiKey: 'demo', authDomain: 'demo' });
const auth = getAuth(app); connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
const fns = getFunctions(app, 'us-central1'); connectFunctionsEmulator(fns, '127.0.0.1', 5001);
const cdb = getClientDb(app); connectFirestoreEmulator(cdb, '127.0.0.1', 8080);
const cred = await signInAnonymously(auth);
const uid = cred.user.uid;
await seed(async db => {
  await setDoc(doc(db, `cadets/${uid}`), { ...base, nickname: 'Fn' });
  await setDoc(doc(db, `groupChallenges/g1/members/${uid}`), { uid, status: 'active', total: 0 });
  await setDoc(doc(db, 'challenges/c1'), { title: 'Bonus', bonusPoints: 50, active: true, createdAt: new Date() });
});
const call = name => async data => (await httpsCallable(fns, name)(data)).data;
const submit = call('submitSession');
async function readAs(path) { let out; await env.withSecurityRulesDisabled(async ctx => { out = (await getDoc(doc(ctx.firestore(), path))).data(); }); return out; }
const readCadet = () => readAs(`cadets/${uid}`);
await sleep(1500);

let r1;
await t('submitSession scores 71 push-ups as 100 on the server', async () => {
  r1 = await submit({ sessionId: 'sess_000001', type: 'pushup', pushupReps: 71 });
  assert.equal(r1.score, 100); assert.equal(r1.lancerScore, 100); assert.equal(r1.newTier >= 2, true);
  assert.ok(r1.newBadges.includes('first_blood'));
});
await t('a retried submit does not double count', async () => {
  const again = await submit({ sessionId: 'sess_000001', type: 'pushup', pushupReps: 71 });
  assert.equal(again.duplicate, true);
  assert.equal((await readCadet()).lancerScore, 100);
});
await t('a forged score in the request is ignored', async () => {
  const r = await submit({ sessionId: 'sess_000002', type: 'pushup', pushupReps: 10, score: 120, pushupScore: 120 });
  assert.equal(r.score, 14);
});
await t('impossible reps are refused', async () => {
  await assert.rejects(submit({ sessionId: 'sess_000003', type: 'pushup', pushupReps: 5000 }));
});
await t('only 8 push-up sessions a day earn points', async () => {
  for (let i = 4; i <= 10; i++) await submit({ sessionId: `sess_00000${i}`.slice(-11), type: 'pushup', pushupReps: 1 });
  const c = await readCadet();
  // sessions 1,2 + 6 more earn (1 pt each); 7th and later extra earn 0
  assert.equal(c.totalSessions, 9);
  assert.equal(c.lancerScore, 100 + 14 + 6 * 1);
});
await t('leaderboard and group goal are updated', async () => {
  const lb = await readAs(`leaderboard/pushups/entries/${uid}`);
  assert.equal(lb.score, 100); assert.equal(lb.nickname, 'Fn');
  const g = await readAs('groupChallenges/g1');
  assert.equal(g.current, 71 + 10 + 7);
});
await t('publicProfiles is filled by the trigger, without age', async () => {
  await sleep(2000);
  const p = await readAs(`publicProfiles/${uid}`);
  assert.equal(p.nickname, 'Fn'); assert.equal(p.age, undefined);
});
await t('claimChallenge pays once', async () => {
  assert.equal((await call('claimChallenge')({ challengeId: 'c1' })).awarded, true);
  assert.equal((await call('claimChallenge')({ challengeId: 'c1' })).awarded, false);
  assert.equal((await readCadet()).lancerScore, 120 + 50);
});
await t('group bonus pays once the goal is done', async () => {
  assert.equal((await call('claimGroupChallengeBonus')({ challengeId: 'g1' })).awarded, true);
  assert.equal((await call('claimGroupChallengeBonus')({ challengeId: 'g1' })).awarded, false);
  assert.equal((await readCadet()).lancerScore, 170 + 25);
});
await t('deleting a session recomputes totals from the ledger', async () => {
  await call('deleteSession')({ sessionId: 'sess_000001' });
  const c = await readCadet();
  assert.equal(c.lancerScore, 195 - 100);
  assert.equal(c.bestPushupReps, 10);
  assert.equal(c.totalSessions, 8);
  assert.equal(c.challengeBonus, 75);
});
await t('non-admins cannot run admin functions', async () => {
  await assert.rejects(call('migrateToV2')({}));
  await assert.rejects(call('deleteSession')({ uid: 'alice', sessionId: 'x' }));
});
await t('migration clears secrets and builds a matching ledger', async () => {
  await seed(async db => {
    await updateDoc(doc(db, `cadets/${uid}`), { isAdmin: true });
    await setDoc(doc(db, 'cadets/legacy'), { ...base, nickname: 'Old', lancerScore: 777 });
    await setDoc(doc(db, 'scores/legacy/sessions/s1'), { type: 'plank', plankSeconds: 200, plankScore: 100, score: 100, createdAt: new Date() });
  });
  const res = await call('migrateToV2')({});
  assert.ok(res.migrated >= 2);
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const cfg = (await getDoc(doc(db, 'admin/config'))).data();
    assert.equal(cfg.anthropicApiKey, undefined); assert.equal(cfg.adminPassword, undefined);
    const mig = (await getDoc(doc(db, 'cadets/legacy/ledger/migration_v2'))).data();
    assert.equal(mig.amount, 677);
  });
});

console.log(`\n${passed} passed`);
await env.cleanup();
process.exit(process.exitCode || 0);
