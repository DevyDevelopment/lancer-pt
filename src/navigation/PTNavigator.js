import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { COLORS, FONTS, SIZES } from '../constants/theme';

import PTMenuScreen from '../screens/pt/PTMenuScreen';
import PushupInstructScreen from '../screens/pt/PushupInstructScreen';
import PushupSessionScreen from '../screens/pt/PushupSessionScreen';
import PushupResultScreen from '../screens/pt/PushupResultScreen';
import PlankInstructScreen from '../screens/pt/PlankInstructScreen';
import PlankSessionScreen from '../screens/pt/PlankSessionScreen';
import PlankResultScreen from '../screens/pt/PlankResultScreen';
import MileInstructScreen from '../screens/pt/MileInstructScreen';
import MileSessionScreen from '../screens/pt/MileSessionScreen';
import MileResultScreen from '../screens/pt/MileResultScreen';
import FitnessTestScreen from '../screens/pt/FitnessTestScreen';
import ScoreCalculatorScreen from '../screens/tools/ScoreCalculatorScreen';
import CompPTScreen from '../screens/pt/CompPTScreen';
import CompEventScreen from '../screens/pt/CompEventScreen';
import CompEventResultsScreen from '../screens/pt/CompEventResultsScreen';

const Stack = createStackNavigator();

// Results screens can't be swiped away mid-save; sessions are full-screen.
const noBack = { headerLeft: () => null, gestureEnabled: false };

export default function PTNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.background, elevation: 0, shadowOpacity: 0, borderBottomWidth: 0 },
        headerTintColor: COLORS.text,
        headerTitleStyle: { fontFamily: FONTS.heading, fontSize: SIZES.lg, letterSpacing: 0.5 },
        headerBackTitleVisible: false,
        cardStyle: { backgroundColor: COLORS.background },
      }}
    >
      <Stack.Screen name="PTMenu" component={PTMenuScreen} options={{ headerShown: false }} />
      <Stack.Screen name="PushupInstruct" component={PushupInstructScreen} options={{ title: 'Push-ups' }} />
      <Stack.Screen name="PushupSession" component={PushupSessionScreen} options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="PushupResult" component={PushupResultScreen} options={{ title: 'Results', ...noBack }} />
      <Stack.Screen name="PlankInstruct" component={PlankInstructScreen} options={{ title: 'Plank' }} />
      <Stack.Screen name="PlankSession" component={PlankSessionScreen} options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="PlankResult" component={PlankResultScreen} options={{ title: 'Results', ...noBack }} />
      <Stack.Screen name="MileInstruct" component={MileInstructScreen} options={{ title: 'Mile run' }} />
      <Stack.Screen name="MileSession" component={MileSessionScreen} options={{ title: 'Mile run', gestureEnabled: false }} />
      <Stack.Screen name="MileResult" component={MileResultScreen} options={{ title: 'Results', ...noBack }} />
      <Stack.Screen name="FitnessTest" component={FitnessTestScreen} options={{ title: 'Fitness test' }} />
      <Stack.Screen name="ScoreCalculator" component={ScoreCalculatorScreen} options={{ headerShown: false }} />
      {/* Legacy name */}
      <Stack.Screen name="PTCalculator" component={ScoreCalculatorScreen} options={{ headerShown: false }} />
      <Stack.Screen name="CompPT" component={CompPTScreen} options={{ title: 'Comp PT team' }} />
      <Stack.Screen name="CompEvent" component={CompEventScreen} options={{ title: 'New competition' }} />
      <Stack.Screen name="CompEventResults" component={CompEventResultsScreen} options={{ title: 'Event results' }} />
    </Stack.Navigator>
  );
}
