// Access keys and first-time setup.
//
// The app's code can be public. What keeps the database private is that
// nobody can read or write anything until they've joined with an active
// access key (a doc in `battalion/{KEY}`), and the Firestore rules check that.
//
// On a fresh, empty database the very first person to sign in becomes the
// owner and admin, and makes the first access key. That works once.

import {
  doc, getDoc, getDocs, collection, writeBatch, updateDoc, deleteDoc, serverTimestamp, setDoc,
} from 'firebase/firestore';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I

/**
 * Turn whatever someone typed or pasted into a key id: upper case letters and
 * numbers only. Spaces, dashes and other punctuation are ignored, so
 * "lancer-pt 2025" and "LANCERPT2025" are the same key. Keys and setup codes
 * are stored this way, and the rules need an exact match.
 */
export function normalizeKey(key) {
  return String(key || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Rules allow key ids of 8 to 32 letters and numbers. */
export const KEY_MIN = 8;
export const KEY_MAX = 32;
export function isValidKey(key) {
  const k = normalizeKey(key);
  return k.length >= KEY_MIN && k.length <= KEY_MAX;
}

/** Show a 12-character random key in groups of 4, easier to read out. */
export function prettyKey(key) {
  const k = String(key || '');
  return /^[A-Z0-9]{12}$/.test(k) ? `${k.slice(0, 4)}-${k.slice(4, 8)}-${k.slice(8)}` : k;
}

// expo-crypto's getRandomValues (native builds that include it), else the
// browser's crypto.getRandomValues (web), else Math.random (older builds).
let expoGetRandomValues = null;
try {
  // Guarded: on a build without the native module this throws, and we fall back.
  const ExpoCrypto = require('expo-crypto');
  if (typeof ExpoCrypto.getRandomValues === 'function') {
    expoGetRandomValues = a => ExpoCrypto.getRandomValues(a);
  }
} catch (_) { /* not available */ }

function secureBytes(n) {
  const arr = new Uint8Array(n);
  try {
    if (expoGetRandomValues) return expoGetRandomValues(arr);
  } catch (_) { /* fall through */ }
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') return c.getRandomValues(arr);
  return null;
}

/** Random characters from ALPHABET, from a secure source when there is one. */
function randomChars(n) {
  const bytes = secureBytes(n);
  if (bytes) return Array.from(bytes, b => ALPHABET[b % ALPHABET.length]).join(''); // 32 divides 256: unbiased
  let out = '';
  for (let i = 0; i < n; i++) out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return out;
}

export function makeAccess(db) {
  /** Normalize what someone typed into a key id. */
  function cleanKey(key) {
    return normalizeKey(key);
  }

  /** A random 12-character key, like LNCR7KQ2XW9P (shown as LNCR-7KQ2-XW9P). */
  function newKey() {
    return randomChars(12);
  }

  /** True when nobody has set up this database yet (show the first-time setup). */
  async function needsOwner() {
    return !(await getDoc(doc(db, 'admin', 'owner'))).exists();
  }

  /** Is this key real and turned on? */
  async function checkKey(key) {
    const id = cleanKey(key);
    if (!isValidKey(id)) return false;
    const snap = await getDoc(doc(db, 'battalion', id));
    return snap.exists() && snap.data().active !== false;
  }

  /**
   * First sign-in on a fresh database: make `uid` the owner and an admin,
   * create their profile and the first access key, all in one write.
   * Needs the one-time setup code that tools/reset-database printed.
   * firstKey (optional) is the access key cadets will use; random if blank.
   * Returns the new key. Fails if someone already set it up.
   */
  async function claimOwner(uid, profile, setupCode, firstKey) {
    let key = newKey();
    if (firstKey != null && String(firstKey).trim() !== '') {
      key = normalizeKey(firstKey);
      if (!isValidKey(key)) {
        throw Object.assign(new Error(`The access key needs ${KEY_MIN} to ${KEY_MAX} letters or numbers (spaces and dashes are ignored).`), { code: 'key-invalid' });
      }
    }
    const code = normalizeKey(setupCode);
    // Setup codes made before 22 Dec 2026 were stored with dashes (ABCD-EFGH-JKLM).
    // The app can't read setup codes, so try the plain form, then the dashed one.
    const tries = [code];
    if (code.length === 12) tries.push(`${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`);
    let lastError;
    for (const tryCode of tries) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'battalion', key), { active: true, label: 'First key', createdBy: uid, createdAt: serverTimestamp() });
      batch.set(doc(db, 'admin', 'owner'), { uid, setupCode: tryCode, createdAt: serverTimestamp() });
      batch.set(doc(db, 'cadets', uid), {
        ...profile, battalionCode: key, isAdmin: true, lancerScore: 0, tier: 1, badges: [],
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
        return key;
      } catch (e) {
        lastError = e;
        if (e?.code !== 'permission-denied') throw e;
      }
    }
    throw lastError;
  }

  /** Admin: list every access key. */
  async function listKeys() {
    const snap = await getDocs(collection(db, 'battalion'));
    return snap.docs.map(d => ({ key: d.id, active: d.data().active !== false, label: d.data().label || '', ...d.data() }));
  }

  /** Admin: make a new key. Returns it. */
  async function createKey(label, createdBy, customKey) {
    let key = newKey();
    if (customKey != null && String(customKey).trim() !== '') {
      key = normalizeKey(customKey);
      if (!isValidKey(key)) {
        throw Object.assign(new Error(`A key needs ${KEY_MIN} to ${KEY_MAX} letters or numbers (spaces and dashes are ignored).`), { code: 'key-invalid' });
      }
      if ((await getDoc(doc(db, 'battalion', key))).exists()) {
        throw Object.assign(new Error('That key already exists. Pick another one.'), { code: 'key-taken' });
      }
    }
    await setDoc(doc(db, 'battalion', key), {
      active: true, label: String(label || '').slice(0, 60), createdBy: createdBy || null, createdAt: serverTimestamp(),
    });
    return key;
  }

  /** Admin: turn a key on or off. People who already joined keep their access. */
  async function setKeyActive(key, active) {
    await updateDoc(doc(db, 'battalion', cleanKey(key)), { active: active === true, updatedAt: serverTimestamp() });
  }

  /** Admin: delete a key. */
  async function deleteKey(key) {
    await deleteDoc(doc(db, 'battalion', cleanKey(key)));
  }

  return { cleanKey, newKey, needsOwner, checkKey, claimOwner, listKeys, createKey, setKeyActive, deleteKey };
}
