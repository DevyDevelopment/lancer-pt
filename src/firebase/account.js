// Email and password sign-in, so a cadet can get their account back after
// deleting the app, on a new phone, or on the web version.
//
// Everyone starts with an anonymous sign-in. "Save your account" links an
// email and password to that same account, so the uid (and every score)
// stays the same. On another device, "Sign in" switches to that account.
// Needs the Email/Password provider turned on in the Firebase console.

import {
  EmailAuthProvider, linkWithCredential, signInWithEmailAndPassword, sendPasswordResetEmail,
} from 'firebase/auth';
import { auth } from './config';

const MESSAGES = {
  'auth/email-already-in-use': 'That email already has an account. Sign in with it instead.',
  'auth/credential-already-in-use': 'That email already has an account. Sign in with it instead.',
  'auth/invalid-email': "That email doesn't look right.",
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/missing-password': 'Enter a password.',
  'auth/wrong-password': "That email and password don't match.",
  'auth/invalid-credential': "That email and password don't match.",
  'auth/invalid-login-credentials': "That email and password don't match.",
  'auth/user-not-found': "That email and password don't match.",
  'auth/user-disabled': 'This account has been turned off.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/network-request-failed': "You're offline. Connect and try again.",
  'auth/operation-not-allowed': "Email sign-in isn't turned on yet. Ask your admin.",
  'auth/provider-already-linked': 'This account already has an email.',
};

/** A friendly message for a Firebase Auth error. */
export function authErrorMessage(e) {
  return MESSAGES[e?.code] || 'Something went wrong. Try again.';
}

function clean(email) { return String(email || '').trim().toLowerCase(); }

/** The email saved on this account, or null if it's still anonymous. */
export function accountEmail() {
  const u = auth.currentUser;
  return u && !u.isAnonymous ? u.email : null;
}

/** Add an email and password to the current account. Scores stay put. */
export async function saveAccount(email, password) {
  const user = auth.currentUser;
  if (!user) throw Object.assign(new Error('Not signed in.'), { code: 'auth/no-current-user' });
  const cred = EmailAuthProvider.credential(clean(email), password);
  const res = await linkWithCredential(user, cred);
  return res.user.email;
}

/**
 * Sign in to a saved account on this device. This replaces the anonymous
 * sign-in, so only offer it before the cadet has joined on this device.
 */
export async function signInWithEmail(email, password) {
  const res = await signInWithEmailAndPassword(auth, clean(email), password);
  return res.user;
}

/** Email a password reset link. Free on the Spark plan. */
export async function sendPasswordReset(email) {
  await sendPasswordResetEmail(auth, clean(email));
}

// Errors that mean the saved sign-in's account was deleted or turned off on the server.
const GONE = new Set([
  'auth/user-token-expired', 'auth/user-not-found', 'auth/user-disabled',
  'auth/invalid-user-token', 'auth/invalid-refresh-token',
]);

/**
 * Check a saved sign-in with the server. Returns 'ok', 'gone' (the account was
 * deleted, for example by a database reset; Firebase signs it out itself), or
 * 'unknown' (offline or a network error: keep the user signed in).
 */
export async function confirmAccount(user) {
  if (!user) return 'unknown';
  try {
    await user.reload();
    return 'ok';
  } catch (e) {
    return GONE.has(e?.code) ? 'gone' : 'unknown';
  }
}
