// Back up and wipe the Lancer PT database. Runs on your computer with a
// service account key (see README.md). Nothing is deleted without `wipe`
// and typing the project id.
//
//   node reset.mjs backup            -> writes a JSON backup, deletes nothing
//   node reset.mjs wipe              -> backup, then deletes all Firestore data
//                                       and profile photos
//   node reset.mjs wipe --logins     -> also deletes every sign-in account
//   node reset.mjs setup-code [CODE] -> replaces the one-time setup code (asks, or random)
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { getAuth } from 'firebase-admin/auth';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';

const PROJECT = process.env.RESET_PROJECT_ID || 'your-firebase-project';
const BUCKET = `${PROJECT}.firebasestorage.app`;
const [mode, ...flags] = process.argv.slice(2);
if (!['backup', 'wipe', 'setup-code'].includes(mode)) {
  console.log('Usage: node reset.mjs backup | wipe [--logins] | setup-code [CODE]');
  process.exit(1);
}
const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
const projectId = process.env.RESET_PROJECT_ID || PROJECT;

initializeApp({ projectId, storageBucket: BUCKET, ...(emulator ? {} : { credential: applicationDefault() }) });
const db = getFirestore();

// One-time setup code: the rules only let the first admin set up with this.
// Same clean-up as the app's normalizeKey (src/firebase/access.js), so what
// you type here and what you type in the app always match.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function normalizeKey(key) {
  return String(key || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
async function makeSetupCode(chosen) {
  let setupCode;
  if (chosen) {
    setupCode = normalizeKey(chosen);
    if (!/^[A-Z0-9]{8,32}$/.test(setupCode)) {
      console.log('A setup code needs 8 to 32 letters or numbers (spaces and dashes are ignored). Not changed.');
      process.exit(1);
    }
  } else {
    const { randomInt } = await import('node:crypto');
    let raw = ''; for (let i = 0; i < 12; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
    setupCode = raw;
  }
  // Only one code works at a time: remove any earlier unused ones.
  const old = await db.collection('setupCodes').listDocuments();
  for (const ref of old) await ref.delete();
  await db.doc(`setupCodes/${setupCode}`).set({ createdAt: new Date() });
  const shown = setupCode.length === 12 ? `${setupCode.slice(0, 4)}-${setupCode.slice(4, 8)}-${setupCode.slice(8)}` : setupCode;
  console.log(`\nYour one-time setup code is:\n\n    ${shown}\n`);
  console.log('Open the app, tap "Set up as admin", and enter this code (capitals, spaces and dashes don\'t matter).');
}
if (mode === 'setup-code') {
  if ((await db.doc('admin/owner').get()).exists) { console.log('This database already has an admin. No code made.'); process.exit(1); }
  let chosen = flags.find(f => !f.startsWith('--'));
  if (!chosen && process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    chosen = (await rl.question('Type the setup code you want (8 to 32 letters or numbers), or press Enter for a random one: ')).trim();
    rl.close();
  }
  await makeSetupCode(chosen || null);
  process.exit(0);
}

// ── Backup: every document, every subcollection ──
async function dumpCollection(col, out) {
  const docs = await col.listDocuments(); // includes docs that only hold subcollections
  for (const ref of docs) {
    const snap = await ref.get();
    if (snap.exists) out[ref.path] = snap.data();
    for (const sub of await ref.listCollections()) await dumpCollection(sub, out);
  }
}
function toJson(v) {
  return JSON.stringify(v, (k, x) => {
    if (x && typeof x === 'object' && typeof x.toDate === 'function') return { __time: x.toDate().toISOString() };
    if (x && typeof x === 'object' && x.constructor?.name === 'GeoPoint') return { __geo: [x.latitude, x.longitude] };
    if (x && typeof x === 'object' && x.constructor?.name === 'DocumentReference') return { __ref: x.path };
    return x;
  }, 2);
}
const out = {};
const roots = await db.listCollections();
for (const col of roots) await dumpCollection(col, out);
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dir = process.env.RESET_BACKUP_DIR || path.join(os.homedir(), 'LancerPT-backups');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `firestore-${projectId}-${stamp}.json`);
fs.writeFileSync(file, toJson({ projectId, takenAt: new Date().toISOString(), documents: out }));
console.log(`Backed up ${Object.keys(out).length} documents from ${roots.length} collections to:\n  ${file}`);
console.log('This file has cadets\' personal info. Keep it off GitHub and shared folders.');

if (mode === 'backup') process.exit(0);

// ── Wipe ──
const logins = flags.includes('--logins');
if (!process.env.RESET_CONFIRM) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log(`\nThis deletes ALL Firestore data${emulator ? '' : ' and profile photos'}${logins ? ' and every sign-in account' : ''} in "${projectId}".`);
  const typed = (await rl.question(`Type the project id (${projectId}) to continue: `)).trim();
  rl.close();
  if (typed !== projectId) { console.log('Not deleted.'); process.exit(1); }
} else if (process.env.RESET_CONFIRM !== projectId) {
  console.log('RESET_CONFIRM does not match the project id. Not deleted.'); process.exit(1);
}

for (const col of roots) { await db.recursiveDelete(col); console.log(`Deleted ${col.id}`); }

if (!emulator) {
  // Old profile photos, if the Storage bucket still works (it needs the paid plan now).
  try {
    const [files] = await getStorage().bucket().getFiles({ prefix: 'profiles/' });
    for (const f of files) await f.delete();
    console.log(`Deleted ${files.length} old profile photos`);
  } catch (e) {
    console.log(`Skipped old profile photos in Storage (${e.code || e.message}).`);
  }
}

if (logins) {
  const auth = getAuth();
  let total = 0, token;
  do {
    const page = await auth.listUsers(1000, token);
    if (page.users.length) { await auth.deleteUsers(page.users.map(u => u.uid)); total += page.users.length; }
    token = page.pageToken;
  } while (token);
  console.log(`Deleted ${total} sign-in accounts`);
}
console.log('\nDone.');
await makeSetupCode();
process.exit(0);
