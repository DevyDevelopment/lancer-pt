import * as Notifications from 'expo-notifications';
import { BRAND } from '../constants/brand';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermissions() {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function scheduleChallengePush(title, body, triggerSeconds = 5) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${BRAND.name}: ${title}`,
      body,
      sound: true,
    },
    trigger: { seconds: triggerSeconds },
  });
}

export async function sendLocalPush(title, body) {
  await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: true },
    trigger: null, // immediate
  });
}

export async function cancelAllNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
