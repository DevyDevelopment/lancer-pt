import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, StyleSheet, StatusBar } from 'react-native';
import { COLORS, FONTS, SIZES } from '../../constants/theme';
import { BRAND } from '../../constants/brand';
import { getCadet } from '../../firebase/firestoreService';
import { useAuth } from '../../hooks/useAuth';

export default function SplashScreen({ navigation }) {
  const { signIn, user } = useAuth();
  const scaleAnim = useRef(new Animated.Value(0.3)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const wordmarkAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 80,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(wordmarkAnim, {
        toValue: 1,
        duration: 400,
        delay: 200,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(async () => {
      try {
        await signIn();
      } catch (e) {
        console.warn('[SplashScreen] signIn failed:', e.message);
        // Proceed anyway — AuthProvider will handle unauthenticated state
      }

      // Route based on auth + profile state rather than always landing on BattalionCode
      try {
        const resolvedUser = user;
        if (resolvedUser) {
          const cadet = await getCadet(resolvedUser.uid);
          if (cadet && cadet.profileComplete) {
            navigation.replace('Main');
            return;
          }
        }
      } catch (e) {
        console.warn('[SplashScreen] profile check failed:', e.message);
      }

      navigation.replace('BattalionCode');
    }, 1600);

    return () => clearTimeout(timer);
  }, [navigation, signIn, user]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.brandSplash} />
      <Animated.View style={[styles.logoWrap, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
        <View style={styles.shield}>
          <Text style={styles.shieldL}>L</Text>
        </View>
      </Animated.View>
      <Animated.View style={{ opacity: wordmarkAnim, alignItems: 'center' }}>
        <Text style={styles.wordmarkMain}>{BRAND.wordmark}</Text>
        <Text style={styles.wordmarkSub}>{BRAND.tagline.toUpperCase()}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.brandSplash,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
  },
  logoWrap: {
    alignItems: 'center',
  },
  shield: {
    width: 120,
    height: 140,
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    borderBottomLeftRadius: 60,
    borderBottomRightRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 20,
  },
  shieldL: {
    fontFamily: FONTS.heading,
    fontSize: 80,
    color: COLORS.primary,
    lineHeight: 90,
  },
  wordmarkMain: {
    fontFamily: FONTS.heading,
    fontSize: 42,
    color: COLORS.accent,
    letterSpacing: 8,
  },
  wordmarkSub: {
    fontFamily: FONTS.regular,
    fontSize: SIZES.base,
    color: COLORS.text,
    letterSpacing: 4,
    marginTop: 4,
  },
});
