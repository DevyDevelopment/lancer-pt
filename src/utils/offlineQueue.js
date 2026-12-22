import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { submitSession, newSessionId } from '../firebase/firestoreService';

// v2 queue: each entry is the exact submitSession input, including the
// sessionId picked on the phone. Replaying it is safe: the server saves a
// session id once, so a flush that half-finished never double counts.
const QUEUE_KEY = 'offline_session_queue_v2';
const LEGACY_KEY = 'offline_session_queue';

// The app's own rules (RuleError) or the database rules said no. Retrying won't help.
const NEVER_SAVES = ['invalid-argument', 'too-short', 'permission-denied'];

let _isFlushing = false;

async function getQueue() {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  let queue = raw ? JSON.parse(raw) : [];
  // Carry over anything left in the old queue format.
  const legacy = await AsyncStorage.getItem(LEGACY_KEY);
  if (legacy) {
    for (const item of JSON.parse(legacy)) {
      const s = item.sessionData || {};
      queue.push({ uid: item.uid, queuedAt: item.queuedAt || Date.now(), input: {
        sessionId: newSessionId(), type: s.type,
        pushupReps: s.pushupReps, plankSeconds: s.plankSeconds, plankWarnings: s.plankWarnings,
        mileSeconds: s.mileSeconds, mileIncomplete: s.mileIncomplete, lapSplits: s.lapSplits,
      } });
    }
    await AsyncStorage.removeItem(LEGACY_KEY);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }
  return queue;
}

/** Save a session for later. `input` is what you would pass to submitSession. */
export async function queueSession(uid, input) {
  const queue = await getQueue();
  queue.push({ uid, input: { ...input, sessionId: input.sessionId || newSessionId() }, queuedAt: Date.now() });
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

/**
 * Send queued sessions. Only drops the ones that can never be saved (for example
 * an impossible mile time). Anything else that fails is kept for the next try.
 * Waits until someone is signed in: right after the app opens nobody is yet.
 * Returns { synced, dropped }.
 */
export async function flushQueue(currentUid) {
  if (_isFlushing || !currentUid) return { synced: 0, dropped: 0 };
  _isFlushing = true;
  try {
    const queue = await getQueue();
    if (queue.length === 0) return { synced: 0, dropped: 0 };
    const { isConnected } = await NetInfo.fetch();
    if (!isConnected) return { synced: 0, dropped: 0 };

    const finished = new Set();
    let synced = 0, dropped = 0;
    for (const item of queue) {
      // Sessions belong to whoever recorded them; wait until they're signed in.
      if (item.uid && item.uid !== currentUid) continue;
      try {
        await submitSession(item.input);
        synced++;
        finished.add(item.input.sessionId);
      } catch (e) {
        if (!NEVER_SAVES.some(code => String(e?.code || '').endsWith(code))) continue;
        dropped++;
        finished.add(item.input.sessionId);
        console.warn('[flushQueue] a queued session was refused:', e?.message);
      }
    }
    // Read again: a session may have been queued while these were sending.
    const left = (await getQueue()).filter(item => !finished.has(item.input.sessionId));
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(left));
    return { synced, dropped };
  } finally {
    _isFlushing = false;
  }
}

export async function getQueuedCount() {
  return (await getQueue()).length;
}
