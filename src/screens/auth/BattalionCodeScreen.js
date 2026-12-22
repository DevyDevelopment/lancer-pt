import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { BRAND } from '../../constants/brand';
import { validateBattalionCode, getCadet, needsOwnerSetup, withTimeout } from '../../firebase/firestoreService';
import { useAuth } from '../../hooks/useAuth';
import { EmailAuthModal } from '../../components/AccountAuth';
import { normalizeKey, KEY_MIN, KEY_MAX } from '../../firebase/access';

export default function BattalionCodeScreen({ navigation }) {
  const { user } = useAuth();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  // True on a fresh database: whoever finishes setup first becomes the admin.
  const [firstSetup, setFirstSetup] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [firstKey, setFirstKey] = useState('');
  const [signInOpen, setSignInOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    withTimeout(needsOwnerSetup(), 15000, 'Checking setup')
      .then(setFirstSetup)
      .catch(e => { console.warn('[BattalionCode] setup check:', e.message); setFirstSetup(false); });
  }, [user]);

  async function handleSubmit() {
    const trimmed = normalizeKey(code);
    if (!trimmed) return;

    setLoading(true);
    try {
      const valid = await withTimeout(validateBattalionCode(trimmed), 15000, 'Checking the key');
      if (!valid) {
        Alert.alert('Invalid Key', 'That access key is not recognized or has been turned off. Check with your instructor.');
        setLoading(false);
        return;
      }

      await AsyncStorage.setItem('battalionCode', trimmed);

      // Check if profile already exists
      if (user) {
        const existing = await withTimeout(getCadet(user.uid), 15000, 'Loading your profile').catch(() => null);
        if (existing && existing.profileComplete) {
          // Already onboarded — navigate directly to main (handled by AppNavigator)
          setLoading(false);
          return;
        }
      }

      navigation.navigate('ProfileSetup', { battalionCode: trimmed });
    } catch (e) {
      Alert.alert('Error', e?.code === 'timeout' ? e.message : `Could not verify the key. ${e?.message || ''}`.trim());
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.inner}>
        <View style={styles.headerWrap}>
          <Text style={styles.title}>{BRAND.wordmark}</Text>
          <Text style={styles.subtitle}>{firstSetup ? 'First-time setup' : 'Enter your access key to join'}</Text>
        </View>

        {firstSetup ? (
          <View style={styles.card}>
            <Text style={styles.label}>SET UP {BRAND.wordmark}</Text>
            <Text style={styles.setupText}>
              Nobody has set up this battalion yet. Enter the setup code from the reset
              script, finish your profile, and you'll be the admin. You'll get an access
              key to share with your cadets.
            </Text>
            <TextInput
              style={[styles.input, { marginTop: SPACING.base }]}
              value={setupCode}
              onChangeText={t => setSetupCode(t.toUpperCase())}
              placeholder="SETUP CODE"
              placeholderTextColor={COLORS.textDim}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={32}
            />
            <Text style={[styles.label, { marginTop: SPACING.xl }]}>YOUR CADETS' ACCESS KEY (OPTIONAL)</Text>
            <TextInput
              style={styles.input}
              value={firstKey}
              onChangeText={t => setFirstKey(t.toUpperCase())}
              placeholder="LEAVE EMPTY FOR RANDOM"
              placeholderTextColor={COLORS.textDim}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={40}
            />
            <Text style={styles.hint}>
              {`Choose the key your cadets will type to join: ${KEY_MIN} to ${KEY_MAX} letters or numbers (spaces and dashes are ignored). You can make more later in Admin.`}
            </Text>
            <TouchableOpacity
              style={[styles.btn, !setupCode.trim() && { opacity: 0.6 }]}
              disabled={!setupCode.trim()}
              onPress={() => {
                const k = normalizeKey(firstKey);
                if (k && (k.length < KEY_MIN || k.length > KEY_MAX)) {
                  Alert.alert('Access key', `The access key needs ${KEY_MIN} to ${KEY_MAX} letters or numbers, or leave it empty for a random one.`);
                  return;
                }
                navigation.navigate('ProfileSetup', { setupOwner: true, setupCode: normalizeKey(setupCode), firstKey: k });
              }}
            >
              <Text style={styles.btnText}>SET UP AS ADMIN</Text>
            </TouchableOpacity>
          </View>
        ) : (

        <View style={styles.card}>
          <Text style={styles.label}>ACCESS KEY</Text>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={t => setCode(t.toUpperCase())}
            placeholder="ABCD-EFGH-JKLM"
            placeholderTextColor={COLORS.textDim}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={32}
          />
          <Text style={styles.hint}>Get this key from your instructor or team leader.</Text>

          <TouchableOpacity
            style={[styles.btn, loading && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color={COLORS.text} />
              : <Text style={styles.btnText}>JOIN BATTALION</Text>
            }
          </TouchableOpacity>
        </View>
        )}

        {/* Already saved an account on another phone or the web? Sign in to it. */}
        <TouchableOpacity style={styles.signInLink} onPress={() => setSignInOpen(true)}>
          <Text style={styles.signInText}>Already have an account? <Text style={{ color: COLORS.accent }}>Sign in</Text></Text>
        </TouchableOpacity>
        <EmailAuthModal
          visible={signInOpen} mode="signin" onClose={() => setSignInOpen(false)}
          onDone={() => setSignInOpen(false)}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  inner: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  headerWrap: {
    alignItems: 'center',
    marginBottom: SPACING.xxxl,
  },
  title: {
    fontFamily: FONTS.heading,
    fontSize: SIZES.huge,
    color: COLORS.accent,
    letterSpacing: 6,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: SIZES.base,
    color: COLORS.textMuted,
    marginTop: SPACING.sm,
    letterSpacing: 1,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  label: {
    fontFamily: FONTS.subheading,
    fontSize: SIZES.sm,
    color: COLORS.textDim,
    letterSpacing: 2,
    marginBottom: SPACING.sm,
  },
  input: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    fontFamily: FONTS.heading,
    fontSize: SIZES.xl,
    padding: SPACING.base,
    letterSpacing: 4,
    textAlign: 'center',
  },
  signInLink: { alignItems: 'center', paddingVertical: SPACING.base, marginTop: SPACING.base },
  signInText: { fontFamily: FONTS.regular, fontSize: SIZES.base, color: COLORS.textMuted },
  setupText: {
    fontFamily: FONTS.regular,
    fontSize: SIZES.base,
    color: COLORS.textMuted,
    lineHeight: 22,
  },
  hint: {
    fontFamily: FONTS.light,
    fontSize: SIZES.sm,
    color: COLORS.textDim,
    marginTop: SPACING.sm,
    textAlign: 'center',
  },
  btn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    padding: SPACING.base,
    alignItems: 'center',
    marginTop: SPACING.xl,
  },
  btnText: {
    fontFamily: FONTS.heading,
    fontSize: SIZES.lg,
    color: COLORS.onPrimary,
    letterSpacing: 3,
  },
});
