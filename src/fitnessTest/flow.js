// Runs the active fitness test: keeps it saved on the phone after every step,
// hands results over from the event screens, and saves finished events.
//
// Event screens only need two calls:
//   markEventStarted(route, 'pushup')                      when START is pressed
//   finishEvent(navigation, route, 'pushup', resultParams) when the event ends
// Opened normally, finishEvent goes to the usual results screen. Opened with
// params.fitnessTestId, it saves the result and returns to the test.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { submitSession, newSessionId, isOfflineError } from '../firebase/firestoreService';
import { queueSession } from '../utils/offlineQueue';
import { scoreSession, tooShortReason } from '../utils/progressRules';
import { EVENTS, REST_MS, createTest, startEvent, recordResult, sessionInput } from './testState';
import { scheduleRestAlert, cancelRestAlert } from './restAlert';

const RESULT_ROUTE = { pushup: 'PushupResult', plank: 'PlankResult', mile: 'MileResult' };
const keyFor = uid => `fitness_test_v1_${uid}`;

let current = null;
let currentUid = null;
let writes = Promise.resolve();
const listeners = new Set();

function set(next) {
  current = next;
  listeners.forEach(fn => fn());
  const uid = currentUid;
  // One write at a time, so an older copy can never land last.
  writes = writes
    .then(() => (next ? AsyncStorage.setItem(keyFor(uid), JSON.stringify(next)) : AsyncStorage.removeItem(keyFor(uid))))
    .catch(e => console.warn('[fitnessTest] could not save progress:', e?.message));
}

/** The active test, or null. Re-renders when it changes. */
export function useFitnessTest() {
  return useSyncExternalStore(
    fn => { listeners.add(fn); return () => listeners.delete(fn); },
    () => current, () => current,
  );
}

/** Loads this cadet's unfinished test after the app was closed. */
export async function loadTest(uid) {
  if (!uid || uid === currentUid) return;
  currentUid = uid;
  current = null;
  listeners.forEach(fn => fn());
  try {
    const raw = await AsyncStorage.getItem(keyFor(uid));
    const test = raw ? JSON.parse(raw) : null;
    if (uid !== currentUid || current || test?.v !== 1) return;
    current = test;
    listeners.forEach(fn => fn());
  } catch (e) {
    console.warn('[fitnessTest] could not load progress:', e?.message);
  }
}

export function beginTest(gender) {
  set(createTest({
    id: newSessionId(), gender, now: Date.now(),
    sessionIds: Object.fromEntries(EVENTS.map(e => [e, newSessionId()])),
  }));
}

const inTest = route => !!current && route?.params?.fitnessTestId === current.id;

export function markEventStarted(route, event) {
  if (!inTest(route)) return;
  cancelRestAlert();
  set(startEvent(current, event, Date.now()));
}

export function finishEvent(navigation, route, event, params) {
  if (!inTest(route)) {
    navigation.replace(RESULT_ROUTE[event], params);
    return;
  }
  const now = Date.now();
  const { routeCoords, ...result } = params; // the GPS trail is long and the test doesn't use it
  const next = recordResult(current, event, result, now);
  try {
    scoreSession(sessionInput(next, event), next.gender);
    set(next);
    if (event !== 'mile') scheduleRestAlert(REST_MS, event === 'pushup' ? 'plank' : 'mile run');
  } catch (e) {
    // An impossible value, like a two-minute mile from a GPS jump. Let them redo the event.
    set({ ...current, notice: e.message });
  }
  navigation.popTo('FitnessTest');
}

let saving = null;

/** Saves every finished event. Safe to call again: each event keeps its own session id. */
export function saveResults(uid, options) {
  if (!saving) saving = saveAll(uid, options).finally(() => { saving = null; });
  return saving;
}

async function saveAll(uid, { asTest = true } = {}) {
  const out = { queued: 0, badges: [], newTier: null, refused: null };
  const id = current?.id;
  for (const event of EVENTS) {
    if (current?.id !== id || !current?.results[event] || current.saved[event]) continue;
    const input = sessionInput(current, event, { asTest });
    let status = 'saved';
    if (tooShortReason(input)) {
      status = 'skipped'; // worth 0 in the test, and never a session of its own
    } else {
      try {
        if ((await NetInfo.fetch()).isConnected === false) throw new Error('offline');
        const res = await submitSession(input);
        out.badges.push(...(res.newBadges || []));
        if (res.newTier > res.oldTier) out.newTier = res.newTier;
      } catch (e) {
        if (isOfflineError(e)) {
          await queueSession(uid, input);
          status = 'queued';
          out.queued++;
        } else if (e?.code === 'invalid-argument') {
          status = 'refused';
          out.refused = e.message;
        } else throw e;
      }
    }
    if (current?.id !== id) break;
    set({ ...current, saved: { ...current.saved, [event]: status } });
  }
  return out;
}

/** Stops an unfinished test. Finished events are saved as normal sessions. */
export async function abandonTest(uid) {
  cancelRestAlert();
  try {
    return await saveResults(uid, { asTest: false });
  } catch (e) {
    // The save failed for some other reason: keep the events on the phone to send later.
    for (const event of EVENTS) {
      const input = current?.results[event] && !current.saved[event] && sessionInput(current, event, { asTest: false });
      if (input && !tooShortReason(input)) await queueSession(uid, input);
    }
    return null;
  } finally {
    set(null);
  }
}

export function closeTest() {
  cancelRestAlert();
  set(null);
}
