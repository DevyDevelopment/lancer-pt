// Keeps the phone from locking by itself during a session: a locked phone stops the
// camera and GPS. The native part ships inside Expo, so this needs no extra package.
// The browser version is useKeepScreenOn.web.js.
import { useEffect } from 'react';
import { requireOptionalNativeModule } from 'expo';

const KeepAwake = requireOptionalNativeModule('ExpoKeepAwake');
let count = 0;

export function useKeepScreenOn() {
  useEffect(() => {
    if (!KeepAwake) return undefined;
    const tag = `lancer-${++count}`;
    KeepAwake.activate(tag).catch(() => {});
    return () => { KeepAwake.deactivate(tag).catch(() => {}); };
  }, []);
}
