import { registerRootComponent } from 'expo';
import './src/web/setup';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
// The web page sets __lancerInstallGate while it shows "Add to Home Screen" steps instead of the app.
if (!globalThis.__lancerInstallGate) registerRootComponent(App);
