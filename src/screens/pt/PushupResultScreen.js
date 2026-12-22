import React, { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { EVENT_META } from '../../constants/theme';
import ResultLayout from '../../components/ResultLayout';
import { getPushupScore } from '../../data/pushupScores';
import { useAuth } from '../../hooks/useAuth';
import { submitSession, isOfflineError, newSessionId } from '../../firebase/firestoreService';
import { queueSession } from '../../utils/offlineQueue';
import { TIER_COLORS, getTierFromScore } from '../../constants/tiers';
import RankUpModal from '../../components/RankUpModal';

const REASONS = {
  manual:     'Session ended manually',
  missed:     'Missed cadence rep — session ended',
  form_break: 'Form break detected — session ended',
};

export default function PushupResultScreen({ navigation, route }) {
  const { reps = 0, reason = 'manual', gender } = route.params || {};
  const { cadet, refreshCadet, setQueuedSessions, clearPendingRankUp } = useAuth();
  const [saving,       setSaving]       = useState(false);
  const [saved,        setSaved]        = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);
  const [rankedUpTo,   setRankedUpTo]   = useState(null);
  const [earnedBadges, setEarnedBadges] = useState([]);
  const [capped,       setCapped]       = useState(false);
  const sessionIdRef = useRef(newSessionId());

  const score    = getPushupScore(reps, gender || cadet?.gender || 'Male');
  const prevBest = cadet?.bestPushupScore || 0;
  const isNewPB  = score > prevBest;

  async function handleSubmit() {
    if (!cadet || saving) return;
    setSaving(true);
    // One id per result screen, so a retry after a dropped connection is never saved twice.
    const input = { ...{ type: 'pushup', pushupReps: reps }, sessionId: sessionIdRef.current };
    try {
      // The server scores the session and updates bests, points, tier, badges,
      // streak, group goals, leaderboards and battalion totals.
      const res = await submitSession(input);
      if (res.newTier > res.oldTier) setRankedUpTo(res.newTier);
      if (res.newBadges?.length) setEarnedBadges(res.newBadges);
      if (res.scoreForRanking === 0 && res.score > 0) setCapped(true);
      setSaved(true);
    } catch (e) {
      if (e?.code === 'too-short') {
        Alert.alert('Too short to count', e.message);
        setSaving(false);
        return;
      }
      const net = await NetInfo.fetch();
      if (!net.isConnected || isOfflineError(e)) {
        await queueSession(cadet.id, input);
        setQueuedSessions(prev => (prev || 0) + 1);
        setSavedOffline(true);
        setSaved(true);
      } else {
        Alert.alert('Could not save', e?.message || 'Try again in a moment.');
        console.error(e);
      }
    }
    setSaving(false);
  }

  return (
    <ResultLayout
      meta={EVENT_META.pushup}
      reason={REASONS[reason] || reason}
      value={reps}
      valueLabel="Verified reps"
      score={score}
      prevBest={prevBest}
      isNewPB={isNewPB}
      saving={saving}
      saved={saved}
      savedOffline={savedOffline}
      earnedBadges={earnedBadges}
      capped={capped}
      onSubmit={handleSubmit}
      onDone={() => navigation.navigate('PTMenu')}
    >
      <RankUpModal
        tier={rankedUpTo}
        gender={cadet?.gender}
        visible={!!rankedUpTo}
        onDismiss={() => { setRankedUpTo(null); clearPendingRankUp(); }}
      />
    </ResultLayout>
  );
}
