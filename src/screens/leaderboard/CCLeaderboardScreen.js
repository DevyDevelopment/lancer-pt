// Cadet Challenge leaderboard now lives inside Ranks; this route opens Ranks on that board.
import React from 'react';
import LeaderboardScreen from './LeaderboardScreen';

export default function CCLeaderboardScreen({ navigation, route }) {
  return (
    <LeaderboardScreen
      navigation={navigation}
      route={route}
      initialBoard="cc"
      onBack={() => navigation.goBack()}
    />
  );
}
