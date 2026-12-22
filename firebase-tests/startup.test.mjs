// App start-up: when the app opens the main screens for a cadet profile, using
// the same profileGate() decision as src/hooks/useAuth.js, on real emulator snapshots.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, onSnapshot, collection, disableNetwork, enableNetwork } from 'firebase/firestore';
import { profileGate } from './.build/hooks/profileGate.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const env = await initializeTestEnvironment({
  projectId: 'demo-startup',
  firestore: { rules: fs.readFileSync(new URL('../src/firebase/firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});
await env.clearFirestore();
await env.withSecurityRulesDisabled(async c => {
  await setDoc(doc(c.firestore(), 'battalion/LANCERPT2025'), { active: true });
  await setDoc(doc(c.firestore(), 'cadets/old'), { nickname: 'Old', battalionCode: 'LANCERPT2025', isAdmin: false, lancerScore: 0, tier: 1, badges: [] });
});
let passed = 0;
async function t(name, fn) { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '-', e.message); process.exitCode = 1; } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profileFor = uid => ({ nickname: uid, battalionCode: 'LANCERPT2025', isAdmin: false, lancerScore: 0, tier: 1, badges: [] });

// Mirrors useAuth's listener: records each decision, and "opens the app" on 'show'.
function watch(db, uid, onShow) {
  const actions = [];
  let saved = false, opened = false;
  const unsub = onSnapshot(doc(db, 'cadets', uid), { includeMetadataChanges: true }, snap => {
    const g = profileGate(snap.exists() ? snap.data() : null, snap.metadata, saved);
    saved = g.saved; actions.push(g.action);
    if (g.action === 'show' && !opened) { opened = true; onShow?.(); }
  });
  return { actions, unsub, isOpen: () => opened };
}
function listenBoard(db) {
  return new Promise(res => onSnapshot(collection(db, 'leaderboard/overall/entries'), () => res('ok'), e => res(e.code)));
}

await t('a new cadet joins and the leaderboard loads without a restart', async () => {
  const db = env.authenticatedContext('kim').firestore();
  let board;
  const w = watch(db, 'kim', () => { board = listenBoard(db); });
  await sleep(300);
  assert.deepEqual(w.actions, ['none']);
  await setDoc(doc(db, 'cadets/kim'), profileFor('kim'));
  await sleep(500);
  assert.ok(w.actions.includes('wait'), `expected a wait before the server confirmed: ${w.actions}`);
  assert.equal(w.isOpen(), true);
  assert.equal(await board, 'ok');
  w.unsub();
});

await t('an existing cadet starting offline is not sent to the join screen as "no profile"', async () => {
  const db = env.authenticatedContext('old').firestore();
  await disableNetwork(db);
  const w = watch(db, 'old');
  await sleep(500);
  // No cache on a cold start: the app must treat this as unknown (use the saved copy), never 'none'.
  assert.deepEqual([...new Set(w.actions)], ['offline']);
  await enableNetwork(db);
  await sleep(800);
  assert.equal(w.actions.at(-1), 'show');
  w.unsub();
});

await t('losing connection right after setup waits, then opens once it reconnects', async () => {
  const db = env.authenticatedContext('lee').firestore();
  const w = watch(db, 'lee');
  await sleep(300);
  await disableNetwork(db);
  const write = setDoc(doc(db, 'cadets/lee'), profileFor('lee'));
  await sleep(500);
  assert.equal(w.isOpen(), false, 'must not open the app on an unsaved profile');
  assert.ok(w.actions.includes('wait'));
  // The setup screen's 20-30 s timeout shows a message meanwhile (no endless spinner).
  await enableNetwork(db);
  await write;
  await sleep(500);
  assert.equal(w.isOpen(), true);
  w.unsub();
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
await env.cleanup();
process.exit(process.exitCode || 0);
