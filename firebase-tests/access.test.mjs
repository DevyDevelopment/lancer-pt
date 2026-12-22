// Access keys and first-time owner setup, on a fresh (empty) emulator database.
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, collection, writeBatch } from 'firebase/firestore';
import { makeAccess, normalizeKey, prettyKey } from './.build/firebase/access.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const env = await initializeTestEnvironment({
  projectId: 'demo-lancer-access',
  firestore: { rules: fs.readFileSync(new URL('../src/firebase/firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});
await env.clearFirestore();
const SETUP = 'WXYZ-EFGH-2345'; // a setup code stored the old way, with dashes (what the live database has)
await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), `setupCodes/${SETUP}`), { createdAt: new Date() }); });
let passed = 0;
async function t(name, fn) { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '-', e.message); process.exitCode = 1; } }
async function readAs(path) { let v; await env.withSecurityRulesDisabled(async ctx => { const s = await getDoc(doc(ctx.firestore(), path)); v = s.exists() ? s.data() : null; }); return v; }

const profile = { nickname: 'Dev', fullName: 'Dev D', gender: 'Male', age: 17, jrotcRank: 'C/LTC', company: 'Alpha', specialTeams: [], profileComplete: true };
const db = uid => env.authenticatedContext(uid).firestore();
const devDb = db('dev'), eveDb = db('eve'), samDb = db('sam');
const dev = makeAccess(devDb), eve = makeAccess(eveDb), sam = makeAccess(samDb);

await t('fresh database needs an owner', async () => assert.equal(await dev.needsOwner(), true));
await t('nobody can join without a key on a fresh database', () =>
  assertFails(setDoc(doc(eveDb, 'cadets/eve'), { ...profile, battalionCode: 'ANYTHING1', isAdmin: false, lancerScore: 0, tier: 1, badges: [] })));
await t('cannot claim owner for someone else', async () => {
  const b = writeBatch(eveDb);
  b.set(doc(eveDb, 'admin/owner'), { uid: 'dev' });
  b.set(doc(eveDb, 'battalion/AAAA-BBBB-CCCC'), { active: true });
  b.set(doc(eveDb, 'cadets/eve'), { ...profile, battalionCode: 'AAAA-BBBB-CCCC', isAdmin: true, lancerScore: 0, tier: 1, badges: [] });
  await assertFails(b.commit());
});
await t('cannot become admin without claiming owner', () =>
  assertFails(setDoc(doc(eveDb, 'cadets/eve'), { ...profile, battalionCode: 'X', isAdmin: true, lancerScore: 0, tier: 1, badges: [] })));
await t('being first is not enough without the setup code', async () => { await assert.rejects(eve.claimOwner('eve', profile)); });
await t('a wrong setup code is refused', async () => { await assert.rejects(eve.claimOwner('eve', profile, 'WRON-GCOD-EXXX')); });
await t('setup codes cannot be read', () => assertFails(getDoc(doc(eveDb, `setupCodes/${SETUP}`))));
await t('typed codes are normalized (spaces, lowercase, no dashes, other dashes)', async () => {
  for (const typed of ['wxyz-efgh-2345', ' WXYZ EFGH 2345 ', 'WXYZEFGH2345', 'WXYZ\u2013EFGH\u20142345', 'wxyz_efgh_2345', 'WXYZ--EFGH-2345', 'wx yz-ef gh 23 45'])
    assert.equal(normalizeKey(typed), 'WXYZEFGH2345', typed);
  assert.equal(normalizeKey('lancer-pt 2025'), 'LANCERPT2025');
  assert.equal(normalizeKey('LANCERPTWXYZ'), 'LANCERPTWXYZ'); // a chosen 12-letter code stays as typed
  assert.equal(prettyKey('WXYZEFGH2345'), 'WXYZ-EFGH-2345');
});
let firstKey;
await t('with the setup code, first sign-in becomes owner and admin, with a first key', async () => {
  await assert.rejects(dev.claimOwner('dev', profile, ' wxyz efgh 2345 ', 'abc'), e => e.code === 'key-invalid');
  firstKey = await dev.claimOwner('dev', profile, ' wxyz efgh 2345 ', 'lancer pt-2025');
  assert.equal(firstKey, 'LANCERPT2025');
  assert.equal((await readAs('cadets/dev')).isAdmin, true);
  assert.equal((await readAs('admin/owner')).uid, 'dev');
  assert.equal(await dev.needsOwner(), false);
});
await t('a second person cannot claim owner, even with the code', async () => { await assert.rejects(eve.claimOwner('eve', profile, SETUP)); });
await t('owner doc cannot be changed', () => assertFails(setDoc(doc(devDb, 'admin/owner'), { uid: 'eve' })));
await t('without joining, nothing is readable', async () => {
  await assertFails(getDoc(doc(eveDb, 'admin/config')));
  await assertFails(getDocs(collection(eveDb, 'leaderboard/overall/entries')));
  await assertFails(getDocs(collection(eveDb, 'publicProfiles')));
});
await t('keys cannot be listed by non-admins', () => assertFails(getDocs(collection(eveDb, 'battalion'))));
await t('a wrong key is refused', async () => assert.equal(await eve.checkKey('ZZZZ-ZZZZ-ZZZZ'), false));
await t('a cadet can join with the key, lower case too', async () => {
  assert.equal(await eve.checkKey(firstKey.toLowerCase().replace(/-/g, ' ')), true);
  await assertSucceeds(setDoc(doc(eveDb, 'cadets/eve'), { ...profile, nickname: 'Eve', battalionCode: firstKey.toLowerCase(), isAdmin: false, lancerScore: 0, tier: 1, badges: [] }));
  await assertSucceeds(getDoc(doc(eveDb, 'admin/config')));
});
await t('a member cannot make keys', async () => { await assert.rejects(eve.createKey('mine', 'eve')); });
await t('a member cannot turn a key off', async () => { await assert.rejects(eve.setKeyActive(firstKey, false)); });
let second;
await t('admin can list, make and turn off keys', async () => {
  second = await dev.createKey('Spring cadets', 'dev');
  assert.match(second, /^[A-Z0-9]{12}$/);
  await assert.rejects(dev.createKey('dup', 'dev', 'Lancer-PT 2025'), e => e.code === 'key-taken');
  await assert.rejects(dev.createKey('short', 'dev', 'ab-12'), e => e.code === 'key-invalid');
  assert.equal(await dev.createKey('custom', 'dev', 'bravo company 2026'), 'BRAVOCOMPANY2026');
  const keys = await dev.listKeys();
  assert.equal(keys.length, 3);
  await dev.setKeyActive(second, false);
  assert.equal(await sam.checkKey(second), false);
});
await t('a turned-off key cannot be used to join', () =>
  assertFails(setDoc(doc(samDb, 'cadets/sam'), { ...profile, battalionCode: second, isAdmin: false, lancerScore: 0, tier: 1, badges: [] })));
await t('short or odd key ids are refused', () => assertFails(setDoc(doc(devDb, 'battalion/ABC'), { active: true })));
await t('a member cannot make themselves admin', () => assertFails(updateDoc(doc(eveDb, 'cadets/eve'), { isAdmin: true })));
await t('admin can delete a key', async () => { await dev.deleteKey(second); assert.equal(await readAs(`battalion/${second}`), null); });

await t('a new-style setup code (no dashes) also works', async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'setupCodes/MYOWNCODE99'), { createdAt: new Date() }); });
  const k = await makeAccess(db('neo')).claimOwner('neo', profile, 'my-own code 99');
  assert.match(k, /^[A-Z0-9]{12}$/);
});
console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
await env.cleanup();
process.exit(process.exitCode || 0);
