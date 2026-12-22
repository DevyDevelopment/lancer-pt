import React from 'react';
import { Platform } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { TIER_COLORS } from '../constants/tiers';
import { View, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../hooks/useAuth';
import { COLORS, FONTS } from '../constants/theme';
import { Screen, EmptyState } from '../components/ui';

// Auth
import SplashScreen from '../screens/auth/SplashScreen';
import BattalionCodeScreen from '../screens/auth/BattalionCodeScreen';
import ProfileSetupScreen from '../screens/auth/ProfileSetupScreen';

// Tabs
import HomeScreen from '../screens/home/HomeScreen';
import PTNavigator from './PTNavigator';
import LeaderboardScreen from '../screens/leaderboard/LeaderboardScreen';
import BattalionScreen from '../screens/battalion/BattalionScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

// Stack screens
import AdminScreen from '../screens/admin/AdminScreen';
import RibbonRackScreen from '../screens/profile/RibbonRackScreen';
import CCLeaderboardScreen from '../screens/leaderboard/CCLeaderboardScreen';
import CadetProfileScreen from '../screens/leaderboard/CadetProfileScreen';
import CadetChallengeScreen from '../screens/cadetChallenge/CadetChallengeScreen';
import ScoreCalculatorScreen from '../screens/tools/ScoreCalculatorScreen';
import CalendarScreen from '../screens/home/CalendarScreen';
import GroupChallengeScreen from '../screens/home/GroupChallengeScreen';
import ShareAppScreen from '../screens/profile/ShareAppScreen';

// Route-level guard — rejects non-admins even on direct navigate() calls
function AdminGuard({ navigation, route }) {
  const { cadet } = useAuth();
  if (cadet?.isAdmin) return <AdminScreen navigation={navigation} route={route} />;
  return (
    <Screen onBack={() => navigation.goBack()} scroll={false}>
      <EmptyState
        icon="lock-closed-outline"
        title="Admins only"
        text="You don't have admin access. Ask your instructor if you think this is a mistake."
        action="Go back"
        onAction={() => navigation.goBack()}
      />
    </Screen>
  );
}

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_ICONS = {
  Today: ['today', 'today-outline'],
  Train: ['barbell', 'barbell-outline'],
  Ranks: ['trophy', 'trophy-outline'],
  Battalion: ['people', 'people-outline'],
  Me: ['person-circle', 'person-circle-outline'],
};

function MainTabs() {
  const { cadet } = useAuth();
  const rankColor = TIER_COLORS[cadet?.tier || 1] || COLORS.primary;
  const inviteCount = (cadet?.groupInvites || []).length;
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.background,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          // No safe-area inset on desktop browsers: give the labels room.
          ...(Platform.OS === 'web' ? { height: 70, paddingBottom: 12, paddingTop: 6 } : null),
        },
        tabBarActiveTintColor: rankColor,
        tabBarInactiveTintColor: COLORS.tabInactive,
        tabBarLabelStyle: { fontFamily: FONTS.body, fontSize: 12, fontWeight: '600' },
        tabBarIcon: ({ focused, color, size }) => {
          const [on, off] = TAB_ICONS[route.name] || ['ellipse', 'ellipse-outline'];
          return <Ionicons name={focused ? on : off} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Today" component={HomeScreen} />
      <Tab.Screen name="Train" component={PTNavigator} />
      <Tab.Screen name="Ranks" component={LeaderboardScreen} />
      <Tab.Screen
        name="Battalion"
        component={BattalionScreen}
        options={{ tabBarBadge: inviteCount > 0 ? inviteCount : undefined }}
      />
      <Tab.Screen name="Me" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, cardStyle: { backgroundColor: COLORS.background } }}>
      <Stack.Screen name="Splash" component={SplashScreen} />
      <Stack.Screen name="BattalionCode" component={BattalionCodeScreen} />
      <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
    </Stack.Navigator>
  );
}

function RootStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, cardStyle: { backgroundColor: COLORS.background } }}>
      <Stack.Screen name="Main" component={MainTabs} />
      <Stack.Screen name="Admin" component={AdminGuard} />
      <Stack.Screen name="RibbonRack" component={RibbonRackScreen} />
      <Stack.Screen name="CCLeaderboard" component={CCLeaderboardScreen} />
      <Stack.Screen name="CadetProfile" component={CadetProfileScreen} />
      <Stack.Screen name="CadetChallenge" component={CadetChallengeScreen} />
      <Stack.Screen name="ScoreCalculator" component={ScoreCalculatorScreen} />
      {/* Legacy route name kept so old deep links still work */}
      <Stack.Screen name="PTScoreSimulator" component={ScoreCalculatorScreen} />
      <Stack.Screen name="Calendar" component={CalendarScreen} />
      <Stack.Screen name="GroupChallenge" component={GroupChallengeScreen} />
      <Stack.Screen name="ShareApp" component={ShareAppScreen} />
    </Stack.Navigator>
  );
}

const navTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    background: COLORS.background,
    card: COLORS.surface,
    text: COLORS.text,
    border: COLORS.border,
    primary: COLORS.primary,
    notification: COLORS.danger,
  },
};

export default function AppNavigator() {
  const { user, cadet, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={COLORS.primary} size="large" />
      </View>
    );
  }

  const isOnboarded = user && cadet && cadet.profileComplete;

  return (
    <NavigationContainer theme={navTheme}>
      {isOnboarded ? <RootStack /> : <AuthStack />}
    </NavigationContainer>
  );
}
