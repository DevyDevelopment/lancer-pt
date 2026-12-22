// Browser-only setup for the home screen web app. Imported first from index.js.
import { Alert } from 'react-native';
import { showDialog } from './dialog';

// react-native-web ships Alert.alert as an empty function, which would leave every
// confirm button (like END in a PT session) doing nothing.
Alert.alert = (title, message, buttons, options) => showDialog(title, message, buttons, options);

// Ask the browser not to clear this app's storage: the sign-in lives there.
navigator.storage?.persist?.().catch(() => {});

if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator && !globalThis.__lancerInstallGate) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(e => console.warn('[web] service worker failed:', e.message));
  });
}
