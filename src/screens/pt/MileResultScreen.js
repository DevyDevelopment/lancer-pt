import React, { useRef, useState } from 'react';
import { View, Text, Alert } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { COLORS, FONTS, SIZES, SPACING, EVENT_META, TYPE } from '../../constants/theme';
import { Card } from '../../components/ui';
import ResultLayout from '../../components/ResultLayout';
import { getMileScore, formatMileTime } from '../../data/mileScores';
import { useAuth } from '../../hooks/useAuth';
import { submitSession, isOfflineError, newSessionId } from '../../firebase/firestoreService';
import { queueSession } from '../../utils/offlineQueue';
import { getTierFromScore } from '../../constants/tiers';
import RankUpModal from '../../components/RankUpModal';

export default function MileResultScreen({ navigation, route }) {
  const { seconds = 0, incomplete = false, lapSplits = [], gender } = route.params || {};
  const { cadet, refreshCadet, setQueuedSessions, clearPendingRankUp } = useAuth();
  const [saving,       setSaving]       = useState(false);
  const [saved,        setSaved]        = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);
  const [rankedUpTo,   setRankedUpTo]   = useState(null);
  const [earnedBadges, setEarnedBadges] = useState([]);
  const [capped,       setCapped]       = useState(false);
  const sessionIdRef = useRef(newSessionId());

  const score    = incomplete ? 0 : getMileScore(seconds, gender || cadet?.gender || 'Male');
  const prevBest = cadet?.bestMileScore || 0;
  const isNewPB  = score > prevBest;

  async function handleSubmit() {
    if (!cadet || saving) return;
    setSaving(true);
    // One id per result screen, so a retry after a dropped connection is never saved twice.
    const input = { ...{ type: 'mile', mileSeconds: seconds, mileIncomplete: incomplete, lapSplits }, sessionId: sessionIdRef.current };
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
      meta={EVENT_META.mile}
      value={incomplete ? 'DNF' : formatMileTime(seconds)}
      valueLabel={incomplete ? 'Run not completed' : 'Mile time'}
      dnf={incomplete}
      note={incomplete ? 'Incomplete runs score 0 points' : null}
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
      {lapSplits.length > 0 && (
        <Card>
          <Text style={[TYPE.overline, { marginBottom: SPACING.sm }]}>LAP SPLITS</Text>
          {lapSplits.map((t, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={TYPE.body}>Lap {i + 1}</Text>
              <Text style={{ fontFamily: FONTS.display, fontSize: SIZES.lg, color: COLORS.text }}>{formatMileTime(t)}</Text>
            </View>
          ))}
        </Card>
      )}
      <RankUpModal
        tier={rankedUpTo}
        gender={cadet?.gender}
        visible={!!rankedUpTo}
        onDismiss={() => { setRankedUpTo(null); clearPendingRankUp(); }}
      />
    </ResultLayout>
  );
}
