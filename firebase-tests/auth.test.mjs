// Email/password account recovery on the Auth emulator: the saved account keeps the same uid.
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously, signOut, EmailAuthProvider, linkWithCredential,
  signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import assert from 'node:assert/strict';
let passed = 0;
async function t(name, fn) { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '-', e.code || e.message); process.exitCode = 1; } }
const mk = n => { const app = initializeApp({ apiKey: 'demo', projectId: 'demo-lancer' }, n); const a = getAuth(app); connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true }); return { app, a }; };
const phone1 = mk('phone1'), phone2 = mk('phone2');
const email = `cadet${Date.now()}@example.com`;
let uid;
await t('saving an email keeps the same account', async () => {
  const anon = await signInAnonymously(phone1.a); uid = anon.user.uid;
  const r = await linkWithCredential(anon.user, EmailAuthProvider.credential(email, 'secret123'));
  assert.equal(r.user.uid, uid); assert.equal(r.user.isAnonymous, false);
});
await t('a new phone signs back into the same account', async () => {
  await signInAnonymously(phone2.a);
  const r = await signInWithEmailAndPassword(phone2.a, email, 'secret123');
  assert.equal(r.user.uid, uid);
});
await t('wrong password is refused', async () => {
  await signOut(phone2.a);
  await assert.rejects(signInWithEmailAndPassword(phone2.a, email, 'nope123'));
});
await t('the same email cannot be saved on a second account', async () => {
  const anon = await signInAnonymously(phone2.a);
  await assert.rejects(linkWithCredential(anon.user, EmailAuthProvider.credential(email, 'other123')), e => /already-in-use/.test(e.code));
});
await t('password reset email sends', () => sendPasswordResetEmail(phone2.a, email));
await t('a deleted account is caught at launch and replaced', async () => {
  const phone3 = mk('phone3');
  const u = (await signInAnonymously(phone3.a)).user;
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/demo-lancer/accounts`, { method: 'DELETE' });
  await assert.rejects(u.reload(), e => ['auth/user-token-expired', 'auth/user-not-found'].includes(e.code));
  assert.equal(phone3.a.currentUser, null);
  const fresh = (await signInAnonymously(phone3.a)).user;
  assert.notEqual(fresh.uid, u.uid);
  await deleteApp(phone3.app);
});
console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
await deleteApp(phone1.app); await deleteApp(phone2.app);
process.exit(process.exitCode || 0);
