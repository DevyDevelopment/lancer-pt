import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Alert, TouchableOpacity, StatusBar,
} from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Speech from 'expo-speech';
import { useAudioPlayer } from 'expo-audio';
import { COLORS, FONTS, SIZES, SPACING } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { useKeepScreenOn } from '../../web/useKeepScreenOn';
import CADENCE_AUDIO from '../../web/cadenceAudio';
import { finishEvent, markEventStarted } from '../../fitnessTest/flow';
import {
  PoseCamera, createPushupAnalyzer, createSmoother, createCadenceJudge, useStartGate,
  CADENCE_SCHEDULE, FIRST_UP_MS, DOWN_UP_MS, EVENT_LIMIT_MS,
} from '../../formcheck';

// Push-ups follow the official cadence recording (Chapter 6, 4-5). Its call timings are in
// src/formcheck/cadenceSchedule.js. The 6-minute limit runs from the first "UP".
const UP_BEATS = [FIRST_UP_MS, ...DOWN_UP_MS.map(([, u]) => u)];
const LIMIT_SECS = Math.round(EVENT_LIMIT_MS / 1000);

export default function PushupSessionScreen({ navigation, route }) {
  useKeepScreenOn();
  const insets = useSafeAreaInsets();
  const { cadet } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();

  const cadencePlayer = useAudioPlayer(CADENCE_AUDIO);

  // ─── UI state ───────────────────────────────────────────────────────────────
  const [facing,        setFacing]        = useState('back');
  const [sessionActive, setSessionActive] = useState(false);
  const [repCount,      setRepCount]      = useState(0);
  const [timeLeft,      setTimeLeft]      = useState(LIMIT_SECS);
  const [countdown,     setCountdown]     = useState(null);
  // AI form check: 'loading' until the pose model is ready, then 'ready'; anything else
  // ('error', 'unsupported', 'no_permission') falls back to the old cadence counting.
  const [aiState,       setAiState]       = useState('loading');
  const [aiCue,         setAiCue]         = useState('');
  const [noRepCount,    setNoRepCount]    = useState(0);
  const [flash,         setFlash]         = useState(null); // { kind: 'rep'|'no_rep', text }

  // ─── Refs ──────────────────────────────────────────────────────────────────
  const sessionRef     = useRef({ active: false, repCount: 0 });
  const endedRef       = useRef(false);
  const timerRef       = useRef(null);
  const countdownRef   = useRef(null);
  const upTimeoutsRef  = useRef([]);
  const analyzerRef    = useRef(createPushupAnalyzer());
  const smootherRef    = useRef(createSmoother());
  const aiStateRef     = useRef('loading');
  const flashTimerRef  = useRef(null);
  const lastCueRef     = useRef('');
  const judgeRef       = useRef(null);   // cadence judge, only when the AI is counting
  const audioStartRef  = useRef(0);
  const manualRef      = useRef(false);
  // Start check: phone sideways + whole body visible from the side before START works.
  const gate = useStartGate(aiState);

  // ─── Init ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      if (!permission?.granted) {
        const res = await requestPermission();
        if (!res.granted) {
          Alert.alert('Camera Required', 'Camera access is needed for form feedback.', [
            { text: 'OK', onPress: () => navigation.goBack() },
          ]);
          return;
        }
      }
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    })();
    return cleanup;
  }, []);

  // ─── Countdown ─────────────────────────────────────────────────────────────
  function startCountdown() {
    // The cadence recording has its own "3, 2, 1, and UP", so start it right away.
    beginSession();
  }

  function beginSession() {
    endedRef.current = false;
    markEventStarted(route, 'pushup');
    sessionRef.current = { active: true, repCount: 0, noReps: 0 };
    setSessionActive(true);
    setRepCount(0);
    setTimeLeft(LIMIT_SECS);

    analyzerRef.current.reset();
    smootherRef.current.reset();
    setNoRepCount(0);
    manualRef.current = gate.manual;
    const aiCounting = aiStateRef.current === 'ready' && !gate.manual;
    judgeRef.current = aiCounting ? createCadenceJudge(CADENCE_SCHEDULE) : null;
    setAiCue(aiCounting ? 'DOWN POSITION' : '');

    // Play the cadence recording from the start.
    audioStartRef.current = Date.now();
    cadencePlayer.seekTo(0).then(() => cadencePlayer.play()).catch(() => {});

    // With AI form check, reps are judged from the camera against the cadence (handlePose).
    // Without it, fall back to a +1 on every cadence UP call.
    if (!aiCounting) {
      upTimeoutsRef.current = UP_BEATS.map(ms =>
        setTimeout(() => {
          if (!sessionRef.current.active) return;
          sessionRef.current.repCount++;
          setRepCount(sessionRef.current.repCount);
        }, ms)
      );
    }

    // 6-minute limit from the first UP (shown counting down from the start of the recording).
    timerRef.current = setInterval(() => {
      if (!sessionRef.current.active) return;
      const remaining = Math.max(0, Math.round((EVENT_LIMIT_MS - audioMs()) / 1000));
      setTimeLeft(remaining);
      if (remaining === 30) Speech.speak('Thirty seconds remaining.', { rate: 1.0 });
      if (remaining === 10) Speech.speak('Ten.', { rate: 1.0 });
      if (remaining <= 0)   endSession('timer');
    }, 1000);
  }

  // Milliseconds into the cadence recording: the player's own clock when it's playing,
  // otherwise time since START.
  function audioMs() {
    const ct = cadencePlayer?.currentTime;
    if (typeof ct === 'number' && ct > 0) return ct * 1000;
    return Date.now() - audioStartRef.current;
  }

  // ─── AI form check ─────────────────────────────────────────────────────────
  function handleAiStatus(st) {
    // A runtime failure after the session started switches to manual +/- counting.
    aiStateRef.current = st.state;
    setAiState(st.state);
  }

  function showFlash(kind, text) {
    setFlash({ kind, text });
    clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlash(null), kind === 'rep' ? 600 : 1400);
  }

  function handlePose(pose) {
    // Before START: the start check (phone orientation, whole body visible).
    if (!sessionRef.current.active) gate.feed(pose);

    const keypoints = smootherRef.current.push(pose.keypoints);
    const r = analyzerRef.current.push({ ...pose, keypoints, t: Date.now() });

    // During the test: judge each cadence call (Chapter 6 rules).
    const judge = judgeRef.current;
    if (sessionRef.current.active && judge) {
      const t = audioMs();
      const cue = t < FIRST_UP_MS ? 'DOWN POSITION' : (r.status === 'lost' ? 'MOVE INTO FRAME' : r.cue);
      if (cue !== lastCueRef.current) { lastCueRef.current = cue; setAiCue(cue); }
      for (const e of judge.push(t, r.metrics, analyzerRef.current.calibration)) handleJudgeEvent(e);
      return;
    }

    if (r.cue !== lastCueRef.current) {
      lastCueRef.current = r.cue;
      setAiCue(r.cue);
    }
    if (!sessionRef.current.active || !r.event) return;
    if (r.event.type === 'rep') {
      sessionRef.current.repCount++;
      setRepCount(sessionRef.current.repCount);
      showFlash('rep', String(sessionRef.current.repCount));
      Speech.stop();
      Speech.speak(String(sessionRef.current.repCount), { rate: 1.15 });
    } else if (r.event.type === 'no_rep') {
      sessionRef.current.noReps = (sessionRef.current.noReps || 0) + 1;
      setNoRepCount(sessionRef.current.noReps);
      showFlash('no_rep', r.event.message.toUpperCase());
      Speech.stop();
      Speech.speak(r.event.message, { rate: 1.1 });
    }
  }

  function handleJudgeEvent(e) {
    if (e.type === 'rep') {
      sessionRef.current.repCount++;
      setRepCount(sessionRef.current.repCount);
      showFlash('rep', String(sessionRef.current.repCount));
      Speech.stop();
      Speech.speak(String(sessionRef.current.repCount), { rate: 1.2 });
    } else if (e.type === 'no_rep') {
      sessionRef.current.noReps = (sessionRef.current.noReps || 0) + 1;
      setNoRepCount(sessionRef.current.noReps);
      showFlash('no_rep', e.comment.toUpperCase());
      Speech.stop();
      // Graders repeat the last good rep number with a short comment (Ch. 6, 5b).
      Speech.speak(`${sessionRef.current.repCount}. ${e.comment}`, { rate: 1.2 });
    } else if (e.type === 'end') {
      Speech.stop();
      Speech.speak(e.text.replace(' — event ended', '. Event over.'), { rate: 1.0 });
      endSession(e.reason, e.text);
    }
  }

  // ─── Manual ± adjustment ───────────────────────────────────────────────────
  function adjustRep(delta) {
    if (!sessionRef.current.active) return;
    const next = Math.max(0, sessionRef.current.repCount + delta);
    sessionRef.current.repCount = next;
    setRepCount(next);
  }

  // ─── End ───────────────────────────────────────────────────────────────────
  function endSession(reason = 'manual', reasonText) {
    if (endedRef.current) return;
    endedRef.current = true;
    const reps = sessionRef.current.repCount;
    const noReps = sessionRef.current.noReps || 0;
    cleanup();
    finishEvent(navigation, route, 'pushup', {
      reps, reason, gender: cadet?.gender,
      noReps, aiCounted: !!judgeRef.current,
      ...(reasonText ? { reasonText } : {}),
    });
  }

  function cleanup() {
    sessionRef.current.active = false;
    clearInterval(countdownRef.current);
    clearInterval(timerRef.current);
    clearTimeout(flashTimerRef.current);
    upTimeoutsRef.current.forEach(id => clearTimeout(id));
    upTimeoutsRef.current = [];
    try { cadencePlayer.pause(); } catch (_) {}
    judgeRef.current = null;
    // Don't cut off the spoken reason the event ended.
    if (!endedRef.current) { try { Speech.stop(); } catch (_) {} }
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  }

  function handleEnd() {
    Alert.alert(
      'End Session',
      `End session with ${repCount} rep${repCount !== 1 ? 's' : ''}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'End', style: 'destructive', onPress: () => endSession('manual') },
      ]
    );
  }

  if (!permission) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingText}>Requesting camera...</Text>
      </View>
    );
  }

  const isReady = !sessionActive && countdown === null;

  return (
    <View style={styles.container}>
      <StatusBar hidden />

      <PoseCamera
        facing={facing}
        onPose={handlePose}
        onStatus={handleAiStatus}
        skeletonColor={flash?.kind === 'no_rep' ? COLORS.danger : COLORS.success}
      />
      <View style={styles.scrim} pointerEvents="none" />

      <View style={[styles.overlay, {
        paddingTop: insets.top + SPACING.base,
        paddingBottom: insets.bottom + SPACING.base,
        paddingLeft: insets.left + SPACING.xl,
        paddingRight: insets.right + SPACING.xl,
      }]}>

        {/* ── Top row ─────────────────────────────────────────────────────── */}
        <View style={styles.topRow}>
          <View style={styles.repBox}>
            <Text style={styles.repNum}>{repCount}</Text>
            <Text style={styles.repLabel}>REPS</Text>
            {sessionActive && (
              <View style={styles.adjustRow}>
                <TouchableOpacity style={styles.adjBtn} onPress={() => adjustRep(-1)}>
                  <Text style={styles.adjBtnText}>-</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.adjBtn} onPress={() => adjustRep(1)}>
                  <Text style={styles.adjBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {sessionActive && (
            <View style={styles.timerBox}>
              <Text style={[
                styles.timerText,
                timeLeft <= 30 && { color: COLORS.warning },
                timeLeft <= 10 && { color: COLORS.danger },
              ]}>
                {String(Math.floor(timeLeft / 60)).padStart(1, '0')}:{String(timeLeft % 60).padStart(2, '0')}
              </Text>
              <Text style={styles.timerLabel}>LEFT</Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.flipBtn}
            accessibilityRole="button"
            accessibilityLabel="Switch camera"
            onPress={() => setFacing(f => f === 'back' ? 'front' : 'back')}
          >
            <Ionicons name="camera-reverse-outline" size={24} color={COLORS.text} />
            <Text style={styles.flipLabel}>FLIP</Text>
          </TouchableOpacity>
        </View>

        {/* ── Center ──────────────────────────────────────────────────────── */}
        <View style={styles.centerArea}>
          {countdown !== null ? (
            <View style={styles.countdownBox}>
              <Text style={styles.countdownNum}>{countdown}</Text>
              <Text style={styles.countdownLabel}>GET READY</Text>
            </View>
          ) : flash ? (
            <View style={[styles.phaseBox, flash.kind === 'rep' ? styles.phaseBoxGood : styles.phaseBoxBad]}>
              <Text style={styles.phaseText}>{flash.text}</Text>
            </View>
          ) : (
            <View style={[styles.phaseBox, sessionActive && styles.phaseBoxActive]}>
              <Text style={styles.phaseText}>
                {!sessionActive && gate.hint && !gate.canStart
                  ? gate.hint
                  : aiState === 'ready' && aiCue && !manualRef.current ? aiCue : (sessionActive ? 'GO' : 'READY')}
              </Text>
            </View>
          )}

          <View style={styles.infoChip}>
            <Text style={styles.infoText}>
              {aiState === 'ready'
                ? (sessionActive
                    ? (manualRef.current
                        ? 'MANUAL COUNT  |  AUTO-COUNTS ON EACH UP  |  ADJUST +/- IF NEEDED'
                        : `AI JUDGING TO CADENCE  |  ${noRepCount} NO-REP${noRepCount === 1 ? '' : 'S'}  |  ADJUST +/- IF NEEDED`)
                    : gate.canStart
                      ? 'CAMERA READY  |  START, THEN GET IN THE DOWN POSITION'
                      : 'PHONE ON THE FLOOR SIDEWAYS, 6-8 FT AWAY, SIDE VIEW, WHOLE BODY IN FRAME')
                : aiState === 'loading'
                  ? 'LOADING AI FORM CHECK...'
                  : 'AI FORM CHECK UNAVAILABLE  |  AUTO-COUNTS ON EACH UP  |  ADJUST +/- IF NEEDED'}
            </Text>
          </View>
        </View>

        {/* ── Bottom ──────────────────────────────────────────────────────── */}
        <View style={styles.controls}>
          {isReady && gate.showManualOption && (
            <TouchableOpacity style={styles.manualBtn} onPress={gate.startManual}>
              <Text style={styles.manualBtnText}>COUNT MANUALLY INSTEAD</Text>
            </TouchableOpacity>
          )}
          {isReady && (
            <TouchableOpacity
              style={[styles.startBtn, !gate.canStart && styles.startBtnDisabled]}
              onPress={startCountdown}
              disabled={!gate.canStart}
              accessibilityState={{ disabled: !gate.canStart }}
            >
              <Text style={styles.startBtnText}>{gate.canStart ? 'START' : 'CHECKING CAMERA'}</Text>
            </TouchableOpacity>
          )}
          {sessionActive && (
            <TouchableOpacity style={styles.endBtn} onPress={handleEnd}>
              <Text style={styles.endBtnText}>END</Text>
            </TouchableOpacity>
          )}
          {countdown !== null && (
            <View style={styles.startBtn}>
              <Text style={styles.startBtnText}>GET IN POSITION</Text>
            </View>
          )}
        </View>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: '#000' },
  loading:     { flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center' },
  loadingText: { fontFamily: FONTS.regular, color: COLORS.text, fontSize: SIZES.base },

  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.30)' },
  overlay: { ...StyleSheet.absoluteFillObject, padding: SPACING.xl, justifyContent: 'space-between' },

  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },

  repBox: {
    alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, minWidth: 90,
  },
  repNum:    { fontFamily: FONTS.heading, fontSize: 68, color: COLORS.secondary, lineHeight: 74 },
  repLabel:  { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.textMuted, letterSpacing: 3 },
  adjustRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  adjBtn:    { backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 5 },
  adjBtnText:{ fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text },

  timerBox: {
    alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, minWidth: 90,
  },
  timerText:  { fontFamily: FONTS.heading, fontSize: SIZES.xxxl, color: COLORS.text },
  timerLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 2 },

  flipBtn: {
    alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10,
  },
  flipIcon:  { fontSize: 22, color: COLORS.text },
  flipLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1, marginTop: 2 },

  centerArea:   { alignItems: 'center', gap: 12 },
  countdownBox: {
    alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 20, paddingHorizontal: 40, paddingVertical: 20,
  },
  countdownNum:   { fontFamily: FONTS.heading, fontSize: 96, color: COLORS.accent, lineHeight: 100 },
  countdownLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.textDim, letterSpacing: 4 },

  phaseBox:       { borderRadius: 14, paddingHorizontal: 32, paddingVertical: 14, backgroundColor: 'rgba(0,0,0,0.60)' },
  phaseBoxActive: { backgroundColor: 'rgba(12,12,11,0.8)', borderWidth: 2, borderColor: COLORS.primary },
  phaseBoxGood:   { backgroundColor: 'rgba(34,197,94,0.85)' },
  phaseBoxBad:    { backgroundColor: 'rgba(239,68,68,0.85)' },
  phaseText:      { fontFamily: FONTS.heading, fontSize: SIZES.xxl, color: COLORS.text, letterSpacing: 4 },

  infoChip: { backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5 },
  infoText:  { fontFamily: FONTS.regular, fontSize: SIZES.xs, color: COLORS.warning, letterSpacing: 1 },

  controls: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 12 },
  startBtnDisabled: { opacity: 0.45 },
  manualBtn: { backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14 },
  manualBtnText: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.text, letterSpacing: 1 },
  startBtn: { backgroundColor: COLORS.secondary, borderRadius: 14, paddingHorizontal: 44, paddingVertical: 18 },
  startBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.onPrimary, letterSpacing: 3 },
  endBtn:   { backgroundColor: COLORS.danger, borderRadius: 14, paddingHorizontal: 32, paddingVertical: 18 },
  endBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.text, letterSpacing: 3 },
});
