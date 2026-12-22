// A notification when the rest is over, for when the phone is locked or another
// app is open. The web app can't schedule these, so there it does nothing.
import { Platform } from 'react-native';
import { BRAND } from '../constants/brand';

const ID = 'fitness-test-rest';
const native = Platform.OS !== 'web';
const lib = () => require('expo-notifications');

export async function askForRestAlerts() {
  if (!native) return;
  try {
    const N = lib();
    if ((await N.getPermissionsAsync()).status !== 'granted') await N.requestPermissionsAsync();
  } catch (e) { console.warn('[fitnessTest] notifications unavailable:', e?.message); }
}

export async function scheduleRestAlert(ms, nextName) {
  if (!native) return;
  try {
    const N = lib();
    await N.scheduleNotificationAsync({
      identifier: ID,
      content: { title: 'Rest is over', body: `Open ${BRAND.name} to start your ${nextName}.`, sound: true },
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(ms / 1000)) },
    });
  } catch (e) { console.warn('[fitnessTest] could not schedule the rest alert:', e?.message); }
}

export async function cancelRestAlert() {
  if (!native) return;
  try { await lib().cancelScheduledNotificationAsync(ID); } catch (_) { /* nothing scheduled */ }
}
