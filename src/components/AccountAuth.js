// "Save your account" (Profile) and "Sign in" (join screen), with password reset.
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Modal, KeyboardAvoidingView, Platform, StyleSheet, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../constants/theme';
import {
  accountEmail, saveAccount, signInWithEmail, sendPasswordReset, authErrorMessage,
} from '../firebase/account';

const RESET_SENT = 'If that email has an account, a reset link is on its way.';

/**
 * mode 'save': link an email and password to this account.
 * mode 'signin': sign in to a saved account on this device.
 */
export function EmailAuthModal({ visible, mode, onClose, onDone }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const save = mode === 'save';

  function close() { setError(''); setNote(''); setPassword(''); onClose?.(); }

  async function submit() {
    setError(''); setNote('');
    if (!email.trim()) { setError('Enter your email.'); return; }
    if (password.length < 6) { setError('Use a password with at least 6 characters.'); return; }
    setBusy(true);
    try {
      if (save) await saveAccount(email, password);
      else await signInWithEmail(email, password);
      setPassword('');
      onDone?.(email.trim().toLowerCase());
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setError(''); setNote('');
    if (!email.trim()) { setError('Enter your email first.'); return; }
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setNote(RESET_SENT);
    } catch (e) {
      if (e?.code === 'auth/user-not-found') setNote(RESET_SENT);
      else setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.card}>
          <Text style={styles.title}>{save ? 'Save your account' : 'Sign in'}</Text>
          <Text style={styles.text}>
            {save
              ? 'Add an email and password so you can get back in if you delete the app, get a new phone, or use the web version. Your scores stay the same.'
              : 'Use the email and password you saved on your account.'}
          </Text>
          <TextInput
            style={styles.input} value={email} onChangeText={setEmail} placeholder="Email"
            placeholderTextColor={COLORS.textDim} autoCapitalize="none" autoCorrect={false}
            keyboardType="email-address" textContentType="emailAddress" autoComplete="email"
          />
          <TextInput
            style={styles.input} value={password} onChangeText={setPassword} placeholder="Password (6+ characters)"
            placeholderTextColor={COLORS.textDim} secureTextEntry autoCapitalize="none" autoCorrect={false}
            textContentType={save ? 'newPassword' : 'password'} autoComplete={save ? 'new-password' : 'password'}
            onSubmitEditing={submit}
          />
          {!!error && <Text style={styles.error}>{error}</Text>}
          {!!note && <Text style={styles.note}>{note}</Text>}
          <TouchableOpacity style={[styles.btn, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy}>
            {busy ? <ActivityIndicator color="#0B0D10" /> : <Text style={styles.btnText}>{save ? 'SAVE' : 'SIGN IN'}</Text>}
          </TouchableOpacity>
          {!save && (
            <TouchableOpacity onPress={reset} disabled={busy} style={styles.link}>
              <Text style={styles.linkText}>Forgot password?</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={close} style={styles.link}>
            <Text style={[styles.linkText, { color: COLORS.textMuted }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Profile row: shows the saved email, or offers to save the account. */
export function AccountRow({ onSaved }) {
  const [email, setEmail] = useState(accountEmail());
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity
        style={styles.row} onPress={() => !email && setOpen(true)} disabled={!!email}
        accessibilityRole="button"
      >
        <Ionicons name={email ? 'shield-checkmark-outline' : 'key-outline'} size={22}
          color={email ? COLORS.success : (COLORS.gold || COLORS.accent)} />
        <View style={{ flex: 1, marginLeft: SPACING.md }}>
          <Text style={styles.rowTitle}>{email ? 'Account saved' : 'Save your account'}</Text>
          <Text style={styles.rowSub}>
            {email ? `Signed in as ${email}` : "Add an email so you don't lose your scores on a new phone"}
          </Text>
        </View>
        {!email && <Ionicons name="chevron-forward" size={18} color={COLORS.textDim} />}
      </TouchableOpacity>
      <EmailAuthModal
        visible={open} mode="save" onClose={() => setOpen(false)}
        onDone={(e) => { setEmail(e); setOpen(false); onSaved?.(e); }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: SPACING.xl },
  card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, padding: SPACING.xl, borderWidth: 1, borderColor: COLORS.border },
  title: { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.text, marginBottom: SPACING.sm },
  text: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted, marginBottom: SPACING.base, lineHeight: 20 },
  input: {
    backgroundColor: COLORS.surfaceAlt, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.text, fontFamily: FONTS.regular, fontSize: SIZES.base, padding: SPACING.base, marginBottom: SPACING.sm,
  },
  error: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.danger, marginBottom: SPACING.sm },
  note: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.success, marginBottom: SPACING.sm },
  btn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, padding: SPACING.base, alignItems: 'center', marginTop: SPACING.sm },
  btnText: { fontFamily: FONTS.heading, fontSize: SIZES.base, color: '#0B0D10', letterSpacing: 2 },
  link: { alignItems: 'center', paddingVertical: SPACING.sm, marginTop: SPACING.xs },
  linkText: { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.accent },
  row: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, padding: SPACING.base, marginTop: SPACING.sm,
  },
  rowTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.base, color: COLORS.text },
  rowSub: { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.textMuted, marginTop: 2 },
});
