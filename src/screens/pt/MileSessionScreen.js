import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Alert, TouchableOpacity,
  ScrollView,
} from 'react-native';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
// MapView supports both iOS and Android — Google Maps key required on Android
const MapView = (() => {
  try { return require('react-native-maps').default; } catch { return null; }
})();
const Polyline = (() => {
  try { return require('react-native-maps').Polyline; } catch { return null; }
})();
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { useKeepScreenOn } from '../../web/useKeepScreenOn';
import { watchPosition } from '../../web/watchPosition';
import { finishEvent, markEventStarted } from '../../fitnessTest/flow';
import { formatMileTime } from '../../data/mileScores';

const TARGET_METERS = 1609;

function haversineDistance(c1, c2) {
  const R    = 6371000;
  const lat1 = c1.latitude  * Math.PI / 180;
  const lat2 = c2.latitude  * Math.PI / 180;
  const dLat = (c2.latitude  - c1.latitude)  * Math.PI / 180;
  const dLon = (c2.longitude - c1.longitude) * Math.PI / 180;
  const a    = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function MileSessionScreen({ navigation, route }) {
  const { cadet } = useAuth();
  useKeepScreenOn();

  const [locationGranted, setLocationGranted] = useState(false);
  const [sessionActive,   setSessionActive]   = useState(false);
  const [elapsed,         setElapsed]         = useState(0);
  const [distance,        setDistance]        = useState(0);
  const [routeCoords,     setRouteCoords]     = useState([]);
  const [lapSplits,       setLapSplits]       = useState([]);
  const [pace,            setPace]            = useState(0);      // seconds / km
  // Initial map region — updated to user's first GPS fix
  const [mapRegion, setMapRegion] = useState(null);

  const timerRef    = useRef(null);
  const locationRef = useRef(null);
  const mapRef      = useRef(null);
  const sessionRef  = useRef({
    active:        false,
    startTime:     0,
    lapStartTime:  0,
    lastCoord:     null,
    totalDistance: 0,
    lapDistance:   0,
    routeCoords:   [],
    lapSplits:     [],
  });

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        setLocationGranted(true);
        // Fetch first GPS fix to centre map immediately
        try {
          const loc = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          setMapRegion({
            latitude:      loc.coords.latitude,
            longitude:     loc.coords.longitude,
            latitudeDelta: 0.005,
            longitudeDelta: 0.005,
          });
        } catch (_) { /* use null region — MapView will show default */ }
      } else {
        Alert.alert('Location Required', 'GPS is required for the mile run.', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      }
    })();
    return () => cleanup();
  }, []);

  function startSession() {
    if (!locationGranted) {
      Alert.alert('No GPS', 'Enable location permissions to start.');
      return;
    }

    markEventStarted(route, 'mile');
    const s        = sessionRef.current;
    const now      = Date.now();
    s.active       = true;
    s.startTime    = now;
    s.lapStartTime = now;
    s.lastCoord    = null;
    s.totalDistance = 0;
    s.lapDistance   = 0;
    s.routeCoords   = [];
    s.lapSplits     = [];

    setSessionActive(true);
    setElapsed(0);
    setDistance(0);
    setRouteCoords([]);
    setLapSplits([]);

    Speech.speak('Run started. Good luck.', { rate: 1.0 });

    // Elapsed timer
    timerRef.current = setInterval(() => {
      if (!s.active) return;
      setElapsed(Math.floor((Date.now() - s.startTime) / 1000));
    }, 500);

    // GPS watch
    watchPosition(
      {
        accuracy:         Location.Accuracy.BestForNavigation,
        timeInterval:     1000,
        distanceInterval: 2,
      },
      handleLocation
    ).then(sub => {
      locationRef.current = sub;
      // If cleanup() fired before the subscription resolved, remove it immediately
      if (!sessionRef.current.active) {
        try { sub.remove(); } catch (_) {}
        locationRef.current = null;
      }
    }).catch(err => {
       console.warn('[Mile] GPS watch failed:', err.message);
       Alert.alert('GPS Error', 'Unable to start location tracking. Check that GPS is enabled and try again.');
     });
  }

  function handleLocation(loc) {
    const s = sessionRef.current;
    if (!s.active) return;

    const coord = {
      latitude:  loc.coords.latitude,
      longitude: loc.coords.longitude,
    };

    s.routeCoords.push(coord);
    setRouteCoords([...s.routeCoords]);

    // Centre map on runner
    if (MapView && mapRef.current) {
      mapRef.current.animateToRegion(
        { ...coord, latitudeDelta: 0.003, longitudeDelta: 0.003 },
        300
      );
    }

    if (s.lastCoord) {
      const seg = haversineDistance(s.lastCoord, coord);

      // Ignore GPS jitter (very large or zero jumps)
      if (seg > 0.5 && seg < 100) {
        s.totalDistance += seg;
        s.lapDistance   += seg;
        setDistance(s.totalDistance);

        // Pace in seconds/km
        const elapsedSec = (Date.now() - s.startTime) / 1000;
        if (s.totalDistance > 100) {
          setPace(Math.round(elapsedSec / (s.totalDistance / 1000)));
        }

        // Lap at every 400 m
        if (s.lapDistance >= 400) {
          const lapTime = Math.floor((Date.now() - s.lapStartTime) / 1000);
          s.lapSplits.push(lapTime);
          setLapSplits([...s.lapSplits]);
          s.lapDistance   -= 400;
          s.lapStartTime   = Date.now();

          // Voice callout
          const lapNum    = s.lapSplits.length;
          const pacePerMile = ((Date.now() - s.startTime) / 1000) / (s.totalDistance / 1609);
          const pMin      = Math.floor(pacePerMile / 60);
          const pSec      = Math.round(pacePerMile % 60);
          const pSecStr   = pSec < 10 ? `oh ${pSec}` : String(pSec);
          const distLabel = lapNum === 1 ? 'Four hundred meters.'
                          : lapNum === 2 ? 'Eight hundred meters. Half way.'
                          : lapNum === 3 ? 'Twelve hundred meters. Final stretch!'
                          : `${lapNum * 400} meters.`;
          Speech.speak(
            `${distLabel} Pace: ${pMin} ${pSec > 0 ? pSecStr : ''} per mile.`,
            { rate: 1.05 }
          );
        }

        // Auto-stop at 1609 m
        if (s.totalDistance >= TARGET_METERS) {
          const totalSecs = Math.floor((Date.now() - s.startTime) / 1000);
          Speech.speak('Mile complete!', { rate: 1.0 });
          finishRun(totalSecs);
        }
      }
    }

    s.lastCoord = coord;
  }

  function finishRun(totalSeconds) {
    // Snapshot array data before cleanup() touches the ref
    const lapSplits   = sessionRef.current.lapSplits.slice();
    const routeCoords = sessionRef.current.routeCoords.slice();
    cleanup();
    finishEvent(navigation, route, 'mile', {
      seconds:     totalSeconds,
      incomplete:  false,
      distance:    TARGET_METERS,
      lapSplits,
      gender:      cadet?.gender,
      routeCoords,
    });
  }

  function cleanup() {
    if (sessionRef.current) sessionRef.current.active = false;
    clearInterval(timerRef.current);
    timerRef.current = null;
    try { locationRef.current?.remove?.(); } catch (_) {}
    locationRef.current = null;
    try { Speech.stop(); } catch (_) {}
  }

  function handleManualEnd() {
    Alert.alert(
      'End Run Early?',
      'Ending before 1609 m scores 0 pts.',
      [
        { text: 'Keep Running', style: 'cancel' },
        {
          text: 'End (0 pts)',
          style: 'destructive',
          onPress: () => {
            cleanup();
            finishEvent(navigation, route, 'mile', {
              seconds:   0,
              distance:  Math.round(distance),
              incomplete: true,
              gender:    cadet?.gender,
              lapSplits: sessionRef.current.lapSplits,
            });
          },
        },
      ]
    );
  }

  const distLeft    = Math.max(0, TARGET_METERS - distance);
  const progressPct = Math.min(100, (distance / TARGET_METERS) * 100);
  const showMap     = !!MapView && !!mapRegion;

  return (
    <View style={styles.container}>

      {/* Map (both iOS and Android if react-native-maps configured) */}
      {showMap ? (
        <MapView
          ref={mapRef}
          style={styles.map}
          userInterfaceStyle="dark"
          showsUserLocation
          followsUserLocation={false}
          initialRegion={mapRegion}
        >
          {routeCoords.length > 1 && Polyline && (
            <Polyline
              coordinates={routeCoords}
              strokeColor={COLORS.success}
              strokeWidth={4}
            />
          )}
        </MapView>
      ) : (
        <View style={styles.mapPlaceholder}>
          <Text style={styles.mapPlaceholderIcon}></Text>
          <Text style={styles.mapPlaceholderText}>GPS TRACKING ACTIVE</Text>
          <Text style={styles.mapPlaceholderSub}>
            {sessionActive
              ? `${routeCoords.length} position${routeCoords.length !== 1 ? 's' : ''} recorded`
              : 'Press START RUN to begin'}
          </Text>
        </View>
      )}

      {/* Stats panel (bottom sheet) */}
      <View style={styles.statsPanel}>

        {/* Progress bar */}
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>
        <Text style={styles.distanceText}>
          {Math.round(distance)} m / 1609 m — {Math.round(distLeft)} m remaining
        </Text>

        {/* Key stats row */}
        <View style={styles.statsRow}>
          <StatItem label="ELAPSED"  value={formatMileTime(elapsed)}                  color={COLORS.success} />
          <StatItem label="PACE /MI" value={pace > 0 ? formatMileTime(Math.round(pace * 1.609)) : '--:--'} color={COLORS.primary} />
          <StatItem label="LAPS"     value={String(lapSplits.length)}                 color={COLORS.secondary} />
        </View>

        {/* Lap chips */}
        {lapSplits.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.lapScroll}>
            {lapSplits.map((t, i) => (
              <View key={i} style={styles.lapChip}>
                <Text style={styles.lapLabel}>LAP {i + 1}</Text>
                <Text style={styles.lapTime}>{formatMileTime(t)}</Text>
              </View>
            ))}
          </ScrollView>
        )}

        {/* Start / end */}
        <View style={styles.btnRow}>
          {!sessionActive ? (
            <TouchableOpacity
              style={[styles.startBtn, !locationGranted && styles.btnDisabled]}
              onPress={startSession}
              disabled={!locationGranted}
            >
              <Text style={styles.startBtnText}>
                {locationGranted ? 'START RUN' : 'WAITING FOR GPS...'}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.endBtn} onPress={handleManualEnd}>
              <Text style={styles.endBtnText}>END EARLY</Text>
            </TouchableOpacity>
          )}
        </View>

      </View>
    </View>
  );
}

function StatItem({ label, value, color }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontFamily: FONTS.heading, fontSize: SIZES.xl, color }}>{value}</Text>
      <Text style={{ fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  map:       { flex: 1 },

  mapPlaceholder: {
    flex: 1,
    backgroundColor: '#0a1628',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  mapPlaceholderIcon: { fontSize: 48 },
  mapPlaceholderText: {
    fontFamily: FONTS.heading, fontSize: SIZES.xl,
    color: COLORS.success, letterSpacing: 3,
  },
  mapPlaceholderSub: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textDim },

  statsPanel: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    padding: SPACING.base,
    paddingBottom: SPACING.xl,
  },

  progressBar: {
    height: 6, backgroundColor: COLORS.border,
    borderRadius: RADIUS.round, overflow: 'hidden', marginBottom: SPACING.xs,
  },
  progressFill: { height: '100%', backgroundColor: COLORS.success, borderRadius: RADIUS.round },

  distanceText: {
    fontFamily: FONTS.regular, fontSize: SIZES.sm,
    color: COLORS.textDim, textAlign: 'center',
    marginBottom: SPACING.sm, letterSpacing: 1,
  },

  statsRow: { flexDirection: 'row', marginBottom: SPACING.sm },

  lapScroll: { marginBottom: SPACING.sm },
  lapChip: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    marginRight: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  lapLabel: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1 },
  lapTime:  { fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.text },

  btnRow: { marginTop: SPACING.sm },
  startBtn: {
    backgroundColor: COLORS.success,
    borderRadius: RADIUS.md,
    padding: SPACING.base,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  startBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text, letterSpacing: 3 },
  endBtn: {
    backgroundColor: COLORS.danger,
    borderRadius: RADIUS.md,
    padding: SPACING.base,
    alignItems: 'center',
  },
  endBtnText: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text, letterSpacing: 3 },
});
