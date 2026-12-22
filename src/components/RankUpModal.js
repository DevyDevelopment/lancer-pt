import React, { useEffect, useRef } from 'react';
import RankEmblem from './RankEmblem';
import {
  Animated, Modal, View, Text,
  TouchableOpacity, StyleSheet, Dimensions,
} from 'react-native';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../constants/theme';
import { TIER_COLORS, TIERS } from '../constants/tiers';
import { getTierTitle } from '../utils/tierEngine';

const { width: SW } = Dimensions.get('window');
const NUM_PARTICLES = 16;

/** Pre-built array of particle angle + distance constants */
const PARTICLE_CONFIG = Array.from({ length: NUM_PARTICLES }, (_, i) => {
  const angle    = (i / NUM_PARTICLES) * 2 * Math.PI;
  const dist     = 90 + (i % 3) * 30;   // 90 / 120 / 150 px
  const size     = i % 2 === 0 ? 10 : 6;
  const shape    = i % 3 === 0 ? 'star' : 'dot';
  return { angle, dist, size, shape };
});

export default function RankUpModal({ tier, gender, visible, onDismiss }) {
  // ── Card + overlay ────────────────────────────────────────────────────────
  const cardScale       = useRef(new Animated.Value(0)).current;
  const overlayOpacity  = useRef(new Animated.Value(0)).current;
  const iconBounce      = useRef(new Animated.Value(0)).current;
  const shimmer         = useRef(new Animated.Value(0)).current;

  // ── Staggered text labels ─────────────────────────────────────────────────
  const labelOpacity    = useRef(new Animated.Value(0)).current;
  const tierNumOpacity  = useRef(new Animated.Value(0)).current;
  const tierTitleOpacity= useRef(new Animated.Value(0)).current;
  const btnOpacity      = useRef(new Animated.Value(0)).current;

  const labelTranslate  = useRef(new Animated.Value(-12)).current;
  const tierNumTranslate= useRef(new Animated.Value(12)).current;

  // ── Particles ─────────────────────────────────────────────────────────────
  const particleAnims = useRef(
    PARTICLE_CONFIG.map(() => ({
      tx: new Animated.Value(0),
      ty: new Animated.Value(0),
      op: new Animated.Value(0),
      sc: new Animated.Value(1),
    }))
  ).current;

  // ── Pulse loop ref (so we can stop it) ────────────────────────────────────
  const pulseLoopRef  = useRef(null);
  const shimmerLoopRef= useRef(null);

  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!visible || !tier) return;

    // ── Reset all values ──
    cardScale.setValue(0.1);
    overlayOpacity.setValue(0);
    iconBounce.setValue(0);
    shimmer.setValue(0);
    labelOpacity.setValue(0);
    tierNumOpacity.setValue(0);
    tierTitleOpacity.setValue(0);
    btnOpacity.setValue(0);
    labelTranslate.setValue(-12);
    tierNumTranslate.setValue(12);
    particleAnims.forEach(p => {
      p.tx.setValue(0); p.ty.setValue(0); p.op.setValue(0); p.sc.setValue(1);
    });

    // ── Phase 1: card spring in + overlay fade ──
    Animated.parallel([
      Animated.spring(cardScale, {
        toValue: 1, friction: 5, tension: 80, useNativeDriver: true,
      }),
      Animated.timing(overlayOpacity, {
        toValue: 1, duration: 250, useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (!finished) return;

      // ── Phase 2: icon bounce ──
      Animated.spring(iconBounce, {
        toValue: 1, friction: 3, tension: 120, useNativeDriver: true,
      }).start();

      // ── Phase 2b: particle burst ──
      const particleBursts = particleAnims.map((p, i) => {
        const { angle, dist } = PARTICLE_CONFIG[i];
        const delay = i * 18;
        return Animated.sequence([
          Animated.delay(delay),
          Animated.parallel([
            Animated.timing(p.op, { toValue: 1, duration: 80, useNativeDriver: true }),
            Animated.spring(p.tx, {
              toValue: Math.cos(angle) * dist,
              friction: 5, tension: 60, useNativeDriver: true,
            }),
            Animated.spring(p.ty, {
              toValue: Math.sin(angle) * dist,
              friction: 5, tension: 60, useNativeDriver: true,
            }),
          ]),
          Animated.timing(p.op, { toValue: 0, duration: 400, useNativeDriver: true }),
        ]);
      });
      Animated.parallel(particleBursts).start();

      // ── Phase 2c: staggered text reveals ──
      Animated.stagger(120, [
        Animated.parallel([
          Animated.timing(labelOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(labelTranslate, { toValue: 0, duration: 300, useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(tierNumOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(tierNumTranslate, { toValue: 0, duration: 300, useNativeDriver: true }),
        ]),
        Animated.timing(tierTitleOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.timing(btnOpacity,       { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start();

      // ── Phase 3: gentle pulse loop ──
      pulseLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(cardScale, { toValue: 1.025, duration: 800, useNativeDriver: true }),
          Animated.timing(cardScale, { toValue: 1.000, duration: 800, useNativeDriver: true }),
        ])
      );
      pulseLoopRef.current.start();

      // ── Phase 3b: shimmer glow ring ──
      shimmerLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(shimmer, { toValue: 1, duration: 900, useNativeDriver: false }),
          Animated.timing(shimmer, { toValue: 0, duration: 900, useNativeDriver: false }),
        ])
      );
      shimmerLoopRef.current.start();
    });
  }, [visible, tier]);

  function handleDismiss() {
    pulseLoopRef.current?.stop();
    shimmerLoopRef.current?.stop();
    Animated.parallel([
      Animated.timing(cardScale,      { toValue: 0.75, duration: 200, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: 0,    duration: 200, useNativeDriver: true }),
    ]).start(() => onDismiss());
  }

  if (!tier) return null;

  const tierColor = TIER_COLORS[tier] || COLORS.primary;
  const tierData  = TIERS[tier - 1];
  const title     = getTierTitle(tier, gender);

  const iconScale  = iconBounce.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.5, 1.25, 1] });
  const ringOpacity= shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });
  const ringWidth  = shimmer.interpolate({ inputRange: [0, 1], outputRange: [2, 3.5] });

  return (
    <Modal visible={!!visible} transparent animationType="none" statusBarTranslucent>
      <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>

        {/* ── Particle burst layer ── */}
        <View style={styles.particleContainer} pointerEvents="none">
          {particleAnims.map((p, i) => {
            const cfg = PARTICLE_CONFIG[i];
            return (
              <Animated.View
                key={i}
                style={[
                  styles.particle,
                  {
                    width: cfg.size, height: cfg.size,
                    borderRadius: cfg.shape === 'dot' ? cfg.size / 2 : 2,
                    backgroundColor: tierColor,
                    opacity: p.op,
                    transform: [{ translateX: p.tx }, { translateY: p.ty }, { scale: p.sc }],
                  },
                ]}
              />
            );
          })}
        </View>

        {/* ── Main card ── */}
        <Animated.View style={[styles.card, { transform: [{ scale: cardScale }] }]}>

          {/* Animated glow ring */}
          <Animated.View style={[
            styles.glowRing,
            { borderColor: tierColor, opacity: ringOpacity, borderWidth: ringWidth, shadowColor: tierColor },
          ]} />

          {/* "RANKED UP!" label */}
          <Animated.Text style={[
            styles.rankedUpLabel,
            { opacity: labelOpacity, transform: [{ translateY: labelTranslate }] },
          ]}>
            RANKED UP
          </Animated.Text>

          {/* Rank emblem */}
          <Animated.View style={{ marginBottom: 8, transform: [{ scale: iconScale }] }}>
            <RankEmblem tier={tier} size={112} />
          </Animated.View>

          {/* Tier number */}
          <Animated.Text style={[
            styles.tierNum, { color: tierColor },
            { opacity: tierNumOpacity, transform: [{ translateY: tierNumTranslate }] },
          ]}>
            TIER {tier}
          </Animated.Text>

          {/* Tier title */}
          <Animated.Text style={[
            styles.tierTitle, { color: tierColor },
            { opacity: tierTitleOpacity },
          ]}>
            {title.toUpperCase()}
          </Animated.Text>

          {/* Tier desc */}
          {tierData?.desc ? (
            <Animated.Text style={[styles.tierDesc, { opacity: tierTitleOpacity }]}>
              {tierData.desc}
            </Animated.Text>
          ) : null}

          {/* CTA */}
          <Animated.View style={{ opacity: btnOpacity, width: '100%' }}>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: tierColor }]}
              onPress={handleDismiss}
              activeOpacity={0.85}
            >
              <Text style={[
                styles.btnText,
                { color: tierColor === COLORS.accent ? COLORS.background : '#fff' },
              ]}>
                LET'S GO! 
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.90)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  particleContainer: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  particle: {
    position: 'absolute',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    paddingVertical: SPACING.xl * 1.5,
    paddingHorizontal: SPACING.xl * 1.2,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    borderColor: COLORS.border,
    // Elevation for Android
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
  },
  glowRing: {
    position: 'absolute',
    top: -3, left: -3, right: -3, bottom: -3,
    borderRadius: RADIUS.xl + 3,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 0,
  },
  rankedUpLabel: {
    fontFamily: FONTS.subheading,
    fontSize: SIZES.xs,
    color: COLORS.textDim,
    letterSpacing: 5,
    marginBottom: SPACING.sm,
  },
  tierIcon: {
    fontSize: 76,
    marginVertical: SPACING.sm,
  },
  tierNum: {
    fontFamily: FONTS.heading,
    fontSize: SIZES.xxxl,
    letterSpacing: 5,
    lineHeight: SIZES.xxxl + 6,
  },
  tierTitle: {
    fontFamily: FONTS.heading,
    fontSize: SIZES.xl,
    letterSpacing: 4,
    marginTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  tierDesc: {
    fontFamily: FONTS.light,
    fontSize: SIZES.sm,
    color: COLORS.textDim,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.lg,
    paddingHorizontal: SPACING.sm,
  },
  btn: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.xl * 1.5,
    paddingVertical: SPACING.base,
    marginTop: SPACING.sm,
    alignItems: 'center',
  },
  btnText: {
    fontFamily: FONTS.heading,
    fontSize: SIZES.lg,
    letterSpacing: 3,
  },
});
