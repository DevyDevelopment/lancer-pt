import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS, FONTS, SIZES, SPACING, RADIUS } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createCadet, updateCadet, claimOwner, withTimeout } from '../../firebase/firestoreService';
import { useAuth } from '../../hooks/useAuth';
import { grantProfileBadges } from '../../utils/badgeEngine';
import { prettyKey } from '../../firebase/access';

const SPECIAL_TEAMS = [
  'Fitness Team', 'Raider Team', 'Armed Drill Team', 'Unarmed Drill Team',
  'Color Guard Team', 'Marksmanship Team', 'Archery Team', 'Drone Team',
  'Sabre Team', 'Academic Team', 'Care Team', 'None',
];

const COMPANIES = ['Alpha Company', 'Bravo Company', 'None'];
const GENDERS = ['Male', 'Female'];

export default function ProfileSetupScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { user, setCadet } = useAuth();
  const { battalionCode, setupOwner, setupCode, firstKey } = route.params || {};

  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [jrotcRank, setJrotcRank] = useState('');
  const [selectedTeams, setSelectedTeams] = useState([]);
  const [company, setCompany] = useState('');
  const [loading, setLoading] = useState(false);

  function toggleTeam(team) {
    if (team === 'None') {
      setSelectedTeams(['None']);
      return;
    }
    setSelectedTeams(prev => {
      const without = prev.filter(t => t !== 'None');
      return without.includes(team)
        ? without.filter(t => t !== team)
        : [...without, team];
    });
  }

  function validate() {
    if (!fullName.trim()) return 'Full Name is required.';
    if (!nickname.trim()) return 'Nickname is required.';
    if (!gender) return 'Please select a gender.';
    const ageNum = parseInt(age);
    if (!age || isNaN(ageNum) || ageNum < 10 || ageNum > 25) return 'Enter a valid age (10–25).';
    if (!jrotcRank.trim()) return 'JROTC Rank is required (e.g. C/PVT).';
    if (!company) return 'Please select a company.';
    return null;
  }

  async function handleCreate() {
    const err = validate();
    if (err) { Alert.alert('Missing Info', err); return; }

    if (!user) {
      Alert.alert('Error', 'No authenticated user. Please restart the app.');
      return;
    }

    setLoading(true);
    try {
      const teams = selectedTeams.filter(t => t !== 'None');
      const badges = grantProfileBadges(teams, company);
      const resolvedCompany = company === 'None' ? '' : company;

      const profileData = {
        fullName: fullName.trim(),
        nickname: nickname.trim(),
        gender,
        age: parseInt(age),
        jrotcRank: jrotcRank.trim(),
        specialTeams: teams,
        company: resolvedCompany,
        battalionCode: battalionCode || '',
        profileComplete: true,
        isAdmin: false,
      };

      if (setupOwner) {
        // First sign-in on a fresh database: become the admin and get the first access key.
        const { battalionCode: _none, isAdmin: _no, ...ownerProfile } = profileData;
        const key = await withTimeout(claimOwner(user.uid, ownerProfile, setupCode, firstKey), 30000, 'Setup');
        await withTimeout(updateCadet(user.uid, { badges }), 20000, 'Saving badges').catch(e => console.warn('[setup] badges:', e.message));
        await AsyncStorage.setItem('uid', user.uid);
        Alert.alert(
          "You're the admin",
          `Your cadets join with this access key:\n\n${prettyKey(key)}\n\nYou can see it, make more keys, or turn keys off any time in Admin > Config > Access keys.`,
        );
        setCadet({ id: user.uid, ...ownerProfile, battalionCode: key, isAdmin: true, badges, lancerScore: 0, tier: 1 });
        return;
      }

      // createCadet always initialises badges to [] — patch them separately
      await withTimeout(createCadet(user.uid, profileData), 20000, 'Saving your profile');
      await withTimeout(updateCadet(user.uid, { badges }), 20000, 'Saving badges').catch(e => console.warn('[setup] badges:', e.message));
      await AsyncStorage.setItem('uid', user.uid);
      setCadet({ id: user.uid, ...profileData, badges, lancerScore: 0, tier: 1 });
    } catch (e) {
      const detail = e?.code === 'timeout' ? e.message
        : e?.code === 'permission-denied'
          ? (setupOwner ? 'The setup code was not accepted, or this battalion is already set up.' : 'That access key was not accepted.')
          : `${e?.message || 'Unknown error'}${e?.code ? ` (${e.code})` : ''}`;
      Alert.alert(setupOwner ? 'Could not finish setup' : 'Could not save your profile', detail);
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.background, paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>CREATE YOUR PROFILE</Text>
        <Text style={styles.subtitle}>This information is used for scoring and leaderboards.</Text>

        <Field label="FULL NAME">
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName}
            placeholder="First Last" placeholderTextColor={COLORS.textDim} />
        </Field>

        <Field label="NICKNAME (shown on leaderboard)">
          <TextInput style={styles.input} value={nickname} onChangeText={setNickname}
            placeholder="LancerOne" placeholderTextColor={COLORS.textDim} maxLength={20} />
        </Field>

        <Field label="GENDER">
          <View style={styles.row}>
            {GENDERS.map(g => (
              <ChipBtn key={g} label={g} selected={gender === g} onPress={() => setGender(g)} />
            ))}
          </View>
        </Field>

        <Field label="AGE">
          <TextInput style={[styles.input, { width: 100 }]} value={age} onChangeText={setAge}
            placeholder="17" placeholderTextColor={COLORS.textDim} keyboardType="numeric" maxLength={2} />
        </Field>

        <Field label="JROTC RANK">
          <TextInput style={styles.input} value={jrotcRank} onChangeText={setJrotcRank}
            placeholder="C/PVT" placeholderTextColor={COLORS.textDim} maxLength={20} autoCapitalize="characters" />
        </Field>

        <Field label="COMPANY">
          <View style={styles.row}>
            {COMPANIES.map(c => (
              <ChipBtn key={c} label={c} selected={company === c} onPress={() => setCompany(c)} />
            ))}
          </View>
        </Field>

        <Field label="SPECIAL TEAMS (select all that apply)">
          <View style={styles.teamGrid}>
            {SPECIAL_TEAMS.map(t => (
              <ChipBtn
                key={t}
                label={t}
                selected={selectedTeams.includes(t)}
                onPress={() => toggleTeam(t)}
                small
              />
            ))}
          </View>
        </Field>

        <TouchableOpacity
          style={[styles.btn, loading && { opacity: 0.6 }]}
          onPress={handleCreate}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color={COLORS.text} />
            : <Text style={styles.btnText}>JOIN THE BATTALION</Text>
          }
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, children }) {
  return (
    <View style={{ marginBottom: SPACING.lg }}>
      <Text style={{ fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.textDim, letterSpacing: 2, marginBottom: SPACING.sm }}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function ChipBtn({ label, selected, onPress, small }) {
  return (
    <TouchableOpacity
      style={[
        styles.chip,
        selected && styles.chipSelected,
        small && styles.chipSmall,
      ]}
      onPress={onPress}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected, small && { fontSize: SIZES.xs }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: 80,
  },
  title: {
    fontFamily: FONTS.heading,
    fontSize: SIZES.xxl,
    color: COLORS.accent,
    letterSpacing: 4,
    marginBottom: SPACING.sm,
  },
  subtitle: {
    fontFamily: FONTS.light,
    fontSize: SIZES.sm,
    color: COLORS.textMuted,
    marginBottom: SPACING.xxxl,
    letterSpacing: 1,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    fontFamily: FONTS.regular,
    fontSize: SIZES.base,
    padding: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  teamGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.round,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    backgroundColor: COLORS.surface,
  },
  chipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipSmall: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  chipText: {
    fontFamily: FONTS.regular,
    fontSize: SIZES.sm,
    color: COLORS.textMuted,
  },
  chipTextSelected: {
    color: COLORS.onPrimary,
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
