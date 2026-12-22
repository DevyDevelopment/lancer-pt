import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { signInAnonymously, onAuthStateChanged, signOut } from 'firebase/auth';
import { Alert } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { auth } from '../firebase/config';
import { listenCadet, getCadet, onSignedIn } from '../firebase/firestoreService';
import { flushQueue, getQueuedCount } from '../utils/offlineQueue';
import { confirmAccount } from '../firebase/account';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { profileGate } from './profileGate';

const LAST_PROFILE_KEY = 'lastCadetProfile';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user,           setUser]           = useState(undefined); // undefined = loading
  const [cadet,          setCadet]          = useState(null);
  const [loading,        setLoading]        = useState(true);
  const [queuedSessions, setQueuedSessions] = useState(0);
  // Passive rank-up: set when the listener detects a tier increase not caused
  // by the current session flow. Result screens call clearPendingRankUp() in
  // their own modal's onDismiss so HomeScreen doesn't show it a second time.
  const [pendingRankUp,  setPendingRankUp]  = useState(null);

  const cadetUnsubRef = useRef(null);
  const prevTierRef   = useRef(null);  // null = first load, skip animation
  const checkedUidRef = useRef(null);  // uid already confirmed with the server this launch
  // True once the cadet profile has been seen as saved on the server (or in the
  // offline cache). Until then, a profile that exists only as a pending local
  // write (right after signup) must not open the main app: the server rules
  // don't see the cadet yet, so every listener there would fail and stop.
  const profileSavedRef = useRef(false);

  // ── Real-time cadet listener, wired per auth session ──────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async firebaseUser => {
      // Tear down previous cadet listener whenever auth state changes
      cadetUnsubRef.current?.();
      cadetUnsubRef.current = null;
      prevTierRef.current   = null;
      profileSavedRef.current = false;

      // A saved sign-in can outlive its account (for example after a database
      // reset), and its token keeps working for up to an hour. Check it with the
      // server once per launch. Offline or network errors keep the user.
      if (firebaseUser && checkedUidRef.current !== firebaseUser.uid) {
        const status = await confirmAccount(firebaseUser);
        if (status === 'gone') {
          const hadEmail = !firebaseUser.isAnonymous;
          checkedUidRef.current = null;
          if (auth.currentUser?.uid === firebaseUser.uid) await signOut(auth).catch(() => {});
          if (hadEmail) {
            Alert.alert('Account not found', 'Your saved account no longer exists. Join again with an access key.');
          }
          // Start fresh. The listener runs again for the new account.
          signInAnonymously(auth).catch(e => console.warn('[useAuth] sign-in failed:', e.message));
          return;
        }
        if (status === 'ok') checkedUidRef.current = firebaseUser.uid;
      }

      setUser(firebaseUser);

      if (firebaseUser) {
        // Subscribe to live cadet document
        cadetUnsubRef.current = listenCadet(
          firebaseUser.uid,
          (profile, meta) => {
            const gate = profileGate(profile, meta, profileSavedRef.current);
            profileSavedRef.current = gate.saved;
            if (gate.action === 'wait') return; // new profile not on the server yet
            if (gate.action === 'none') {
              // Signed in, but no profile: show the join screen.
              setCadet(null);
              setLoading(false);
              AsyncStorage.removeItem(LAST_PROFILE_KEY).catch(() => {});
              return;
            }
            if (gate.action === 'offline') {
              // Offline with nothing cached: use the last profile this phone saw.
              AsyncStorage.getItem(LAST_PROFILE_KEY).then(raw => {
                const last = raw ? JSON.parse(raw) : null;
                if (last && last.id === firebaseUser.uid && !profileSavedRef.current) {
                  profileSavedRef.current = true;
                  setCadet(last);
                }
              }).catch(() => {}).finally(() => setLoading(false));
              return;
            }
            // Keep a copy for offline launches. Timestamps are left out, since a
            // stored copy can't have their toDate() method.
            const plain = Object.fromEntries(Object.entries(profile).filter(([, v]) => !(v && typeof v.toDate === 'function')));
            AsyncStorage.setItem(LAST_PROFILE_KEY, JSON.stringify(plain)).catch(() => {});
            const newTier = profile.tier || 1;

            if (prevTierRef.current !== null && newTier > prevTierRef.current) {
              // Tier increased while app was running — show rank-up modal
              setPendingRankUp(newTier);
            }
            prevTierRef.current = newTier;
            setCadet(profile);
            setLoading(false);
          },
          () => {
            // Error (e.g. no cache + offline) — stop spinner
            setLoading(false);
          }
        );

        // Seed queued session count, and send anything recorded offline
        getQueuedCount().then(setQueuedSessions);
        flushQueue(firebaseUser.uid).then(() => getQueuedCount()).then(setQueuedSessions).catch(() => {});
        // Upgrade old points data, apply rank decay, and check the Iron badge.
        onSignedIn(firebaseUser.uid).catch(() => {});
      } else {
        setCadet(null);
        setPendingRankUp(null);
        setQueuedSessions(0);
        setLoading(false);
      }
    });

    // Never leave the first spinner up forever (slow network, stuck listener).
    const safety = setTimeout(() => setLoading(false), 15000);

    return () => {
      unsub();
      clearTimeout(safety);
      cadetUnsubRef.current?.();
    };
  }, []);

  // ── Auto-flush offline queue when connectivity restores ───────────────────
  useEffect(() => {
    const unsubNet = NetInfo.addEventListener(async state => {
      if (state.isConnected) {
        await flushQueue(auth.currentUser?.uid);
        // Cadet document will self-update via the listener after flush
        const remaining = await getQueuedCount();
        setQueuedSessions(remaining);
      }
    });
    return unsubNet;
  }, []);

  function signIn() {
    return signInAnonymously(auth);
  }

  // Kept for explicit refresh needs (listener handles passive updates)
  function refreshCadet() {
    if (user) getCadet(user.uid).then(setCadet);
  }

  // Result screens call this in their RankUpModal's onDismiss so HomeScreen
  // doesn't re-show the same animation.
  function clearPendingRankUp() {
    setPendingRankUp(null);
  }

  return (
    <AuthContext.Provider value={{
      user, cadet, setCadet, loading,
      signIn, refreshCadet,
      queuedSessions, setQueuedSessions,
      pendingRankUp, clearPendingRankUp,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
