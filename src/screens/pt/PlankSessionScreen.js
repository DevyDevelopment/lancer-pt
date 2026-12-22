import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity, StatusBar } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Speech from 'expo-speech';
import { COLORS, FONTS, SIZES, SPACING } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { formatPlankTime } from '../../data/plankScores';
import { useKeepScreenOn } from '../../web/useKeepScreenOn';
import { finishEvent, markEventStarted } from '../../fitnessTest/flow';
import { PoseCamera, createPlankAnalyzer, createSmoother, useStartGate } from '../../formcheck';

// Chapter 6, 3e: six-minute limit for the plank.
const PLANK_LIMIT_MS = 6 * 60 * 1000;

// AI form check: on-device MoveNet pose detection (src/formcheck). The good-form timer only
// runs while the camera sees a straight plank. If the model can't run (web, or a load
// failure) the screen falls back to timer-only mode, as before.

export default function PlankSessionScreen({ navigation, route }) {
  useKeepScreenOn();
  const insets = useSafeAreaInsets();
  const { cadet } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();

  // ─── UI state ───────────────────────────────────────────────────────────────
  const [facing,         setFacing]         = useState('back');
  const [sessionActive,  setSessionActive]  = useState(false);
  const [goodTime,       setGoodTime]       = useState(0);      // ms of good-form time
  const [timerRunning,   setTimerRunning]   = useState(false);
  const [statusMsg,      setStatusMsg]      = useState('TAP START WHEN READY');
  const [warnings,       setWarnings]       = useState(0);
  const [coachingOn,     setCoachingOn]     = useState(true);
  const [aiState,        setAiState]        = useState('loading');
  const [formBad,        setFormBad]        = useState(false);

  // ─── Session ref (survives re-renders) ─────────────────────────────────────
  const sessionRef = useRef({
    active:          false,
    goodMs:          0,
    timerRunning:    false,
    warnings:        0,
    lastTick:        0,
    lastPoseAt:      0,
  });
  const timerRef     = useRef(null);
  const coachRef     = useRef(true);
  const endedRef     = useRef(false);
  const aiStateRef   = useRef('loading');
  const analyzerRef  = useRef(createPlankAnalyzer());
  const smootherRef  = useRef(createSmoother());
  const lastCueRef   = useRef('');
  const manualRef    = useRef(false);
  const startedAtRef = useRef(0);
  // Start check: phone sideways + whole body visible from the side before START works.
  const gate = useStartGate(aiState);

  useEffect(() => { coachRef.current = coachingOn; }, [coachingOn]);

  useEffect(() => {
    (async () => {
      if (!permission?.granted) {
        const res = await requestPermission();
        if (!res.granted) {
          Alert.alert('Camera Required', 'Camera access is needed for form monitoring.', [
            { text: 'OK', onPress: () => navigation.goBack() },
          ]);
          return;
        }
      }
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    })();
    return cleanup;
  }, []);

  const aiOn = () => aiStateRef.current === 'ready' && !manualRef.current;

  // ─── Session control ───────────────────────────────────────────────────────
  function startSession() {
    markEventStarted(route, 'plank');
    manualRef.current = gate.manual;
    startedAtRef.current = Date.now();
    const s = sessionRef.current;
    s.active          = true;
    s.goodMs          = 0;
    s.timerRunning    = !aiOn(); // with AI, the clock starts once good form is seen
    s.warnings        = 0;
    s.lastTick        = Date.now();
    analyzerRef.current.reset();
    smootherRef.current.reset();

    setSessionActive(true);
    setWarnings(0);
    setGoodTime(0);
    setTimerRunning(s.timerRunning);
    setStatusMsg(aiOn() ? 'GET INTO YOUR PLANK' : 'HOLD YOUR POSITION');

    if (coachRef.current) {
      Speech.speak(aiOn() ? 'Get into your plank. The clock starts on good form.' : 'Session started. Maintain your plank.', { rate: 1.0 });
    }

    // High-resolution timer (100 ms ticks)
    timerRef.current = setInterval(() => {
      const s = sessionRef.current;
      if (!s.active) return;
      const now = Date.now();
      if (now - startedAtRef.current >= PLANK_LIMIT_MS) { endSession('timer'); return; }
      // If pose updates stall (camera hiccup), don't keep counting blind.
      if (aiOn() && s.timerRunning && now - s.lastPoseAt > 700) setRunning(s, false);
      if (s.timerRunning) {
        s.goodMs += now - s.lastTick;
        setGoodTime(s.goodMs);
      }
      s.lastTick = now;
    }, 100);
  }

  function setRunning(s, run) {
    if (s.timerRunning === run) return;
    if (run) s.lastTick = Date.now();
    s.timerRunning = run;
    setTimerRunning(run);
  }

  // ─── AI form check ─────────────────────────────────────────────────────────
  function handleAiStatus(st) {
    aiStateRef.current = st.state;
    setAiState(st.state);
    // Model failed mid-session: keep the clock running like the timer-only mode.
    const s = sessionRef.current;
    if (st.state !== 'ready' && s.active) setRunning(s, true);
  }

  function handlePose(pose) {
    const s = sessionRef.current;
    if (!s.active) gate.feed(pose);
    s.lastPoseAt = Date.now();
    const keypoints = smootherRef.current.push(pose.keypoints);
    const r = analyzerRef.current.push({ ...pose, keypoints, t: Date.now() });
    if (!s.active && !gate.canStart) {
      // Before START, show what the camera setup still needs.
      if (gate.hint && gate.hint !== lastCueRef.current) { lastCueRef.current = gate.hint; setStatusMsg(gate.hint); }
    } else if (r.cue !== lastCueRef.current) {
      lastCueRef.current = r.cue;
      setStatusMsg(r.status === 'good' ? '✓  GOOD FORM — HOLD IT' : `${r.cue}`);
    }
    setFormBad(r.status === 'bad');
    if (!s.active) return;

    setRunning(s, r.timing);

    if (r.event?.type === 'warning') {
      s.warnings = r.event.count;
      setWarnings(s.warnings);
      if (coachRef.current) { Speech.stop(); Speech.speak(`Warning. ${r.event.message}`, { rate: 1.05 }); }
    } else if (r.event?.type === 'end') {
      s.warnings = analyzerRef.current.warnings;
      if (coachRef.current) Speech.speak(r.event.reason === 'body_down' ? 'Body down. Plank over.' : 'Second form break. Plank over.', { rate: 1.0 });
      endSession(r.event.reason);
    }
  }

  // ─── End / cleanup ────────────────────────────────────────────────────────
  function endSession(reason = 'manual') {
    if (endedRef.current) return;
    endedRef.current = true;
    const goodSeconds = Math.floor(sessionRef.current.goodMs / 1000);
    const warns       = sessionRef.current.warnings;
    cleanup();
    finishEvent(navigation, route, 'plank', {
      seconds:  goodSeconds,
      reason,
      warnings: warns,
      gender:   cadet?.gender,
    });
  }

  function cleanup() {
    if (sessionRef.current) sessionRef.current.active = false;
    clearInterval(timerRef.current);
    timerRef.current = null;
    try { Speech.stop(); } catch (_) {}
    // Unlock rather than hard-coding PORTRAIT_UP so we don't override the
    // user's original orientation preference.
    ScreenOrientation.unlockAsync().catch(() => {});
  }

  function handleManualEnd() {
    const secs = Math.floor(sessionRef.current.goodMs / 1000);
    Alert.alert(
      'End Session',
      `End with ${formatPlankTime(secs)} good-form time?`,
      [
        { text: 'Keep Going', style: 'cancel' },
        { text: 'End', style: 'destructive', onPress: () => endSession('manual') },
      ]
    );
  }

  const displaySecs = Math.floor(goodTime / 1000);

  return (
    <View style={styles.container}>
      <StatusBar hidden />

      {/* Camera feed */}
      <PoseCamera
        facing={facing}
        onPose={handlePose}
        onStatus={handleAiStatus}
        skeletonColor={formBad ? COLORS.warning : COLORS.success}
      />

      {/* Scrim */}
      <View style={styles.scrim} pointerEvents="none" />

      <View style={[styles.overlay, {
        paddingTop: insets.top + SPACING.base,
        paddingBottom: insets.bottom + SPACING.base,
        paddingLeft: insets.left + SPACING.xl,
        paddingRight: insets.right + SPACING.xl,
      }]}>

        {/* ── Top row ─────────────────────────────────────────────────────── */}
        <View style={styles.topRow}>
          {/* Timer */}
          <View style={[styles.timerBox, timerRunning && styles.timerBoxActive]}>
            <Text style={[styles.timer, { color: timerRunning ? COLORS.primary : COLORS.warning }]}>
              {formatPlankTime(displaySecs)}
            </Text>
            <Text style={styles.timerLabel}>
              {sessionActive
                ? timerRunning ? '● GOOD FORM' : '⏸ PAUSED'
                : 'GOOD-FORM TIME'}
            </Text>
          </View>

          {/* Camera flip */}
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

        {/* ── Center: status ──────────────────────────────────────────────── */}
        <View style={styles.centerArea}>
          <View style={[
            styles.statusBox,
            warnings > 0 && { borderColor: COLORS.warning, borderWidth: 1 },
          ]}>
            <Text style={[
              styles.statusText,
              warnings > 0 && { color: COLORS.warning },
            ]}>
              {statusMsg}
            </Text>
            {warnings > 0 && (
              <Text style={styles.warnText}>{warnings} / 2 WARNINGS</Text>
            )}
            <Text style={styles.aiText}>
              {aiState === 'ready'
                ? (manualRef.current && sessionActive
                    ? 'TIMER-ONLY MODE (CHOSEN)'
                    : !sessionActive && gate.canStart
                      ? 'CAMERA READY  |  TAP START'
                      : 'AI FORM CHECK ON  |  PHONE ON THE FLOOR SIDEWAYS, SIDE VIEW, WHOLE BODY IN FRAME')
                : aiState === 'loading'
                  ? 'LOADING AI FORM CHECK...'
                  : 'AI FORM CHECK UNAVAILABLE  |  TIMER-ONLY MODE'}
            </Text>
          </View>
        </View>

        {/* ── Bottom: controls ─────────────────────────────────────────────── */}
        <View style={styles.controls}>
          {/* Coach toggle */}
          <TouchableOpacity
            style={styles.coachBtn}
            onPress={() => setCoachingOn(v => !v)}
          >
            <Text style={styles.coachText}>{coachingOn ? 'ON' : 'OFF'}</Text>
          </TouchableOpacity>

          {!sessionActive && gate.showManualOption && (
            <TouchableOpacity style={styles.manualBtn} onPress={gate.startManual}>
              <Text style={styles.manualBtnText}>TIME IT MANUALLY INSTEAD</Text>
            </TouchableOpacity>
          )}
          {!sessionActive ? (
            <TouchableOpacity
              style={[styles.startBtn, !gate.canStart && styles.startBtnDisabled]}
              onPress={startSession}
              disabled={!gate.canStart}
              accessibilityState={{ disabled: !gate.canStart }}
            >
              <Text style={styles.startBtnText}>{gate.canStart ? 'START' : 'CHECKING CAMERA'}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.endBtn} onPress={handleManualEnd}>
              <Text style={styles.endBtnText}>END</Text>
            </TouchableOpacity>
          )}
        </View>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  scrim:     { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.28)' },
  overlay:   { ...StyleSheet.absoluteFillObject, padding: SPACING.xl, justifyContent: 'space-between' },

  // Top row
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  timerBox: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.70)',
    borderRadius: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  timerBoxActive: { borderColor: COLORS.primary + '55' },
  timer:      { fontFamily: FONTS.heading, fontSize: 72, lineHeight: 78 },
  timerLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.textMuted, letterSpacing: 2 },

  flipBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  flipIcon:  { fontSize: 22, color: COLORS.text },
  flipLabel: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1, marginTop: 2 },

  // Center
  centerArea: { alignItems: 'center' },
  statusBox: {
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.70)',
    borderRadius: 14,
    paddingHorizontal: 28,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statusText: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.text, letterSpacing: 3 },
  warnText:   { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.warning, marginTop: 6, letterSpacing: 1 },
  aiText:     { fontFamily: FONTS.regular, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 6, letterSpacing: 1 },

  // Bottom controls
  controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  coachBtn: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  coachText: { fontFamily: FONTS.regular, fontSize: SIZES.base, color: COLORS.text },
  startBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingHorizontal: 44,
    paddingVertical: 18,
  },
  startBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.onPrimary, letterSpacing: 4 },
  startBtnDisabled: { opacity: 0.45 },
  manualBtn: { backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14 },
  manualBtnText: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.text, letterSpacing: 1 },
  endBtn: {
    backgroundColor: COLORS.danger,
    borderRadius: 14,
    paddingHorizontal: 32,
    paddingVertical: 18,
  },
  endBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.text, letterSpacing: 4 },
});
