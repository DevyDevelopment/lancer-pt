// Live phone orientation ('landscape' | 'portrait' | 'flat' | 'tilted' | 'unknown') from the
// accelerometer. 'unknown' (no sensor, e.g. web) never blocks a test from starting.
import { useEffect, useState } from 'react';
import { Accelerometer } from 'expo-sensors';
import { phoneOrientation } from './setupCheck';

export default function usePhoneOrientation(enabled = true) {
  const [orientation, setOrientation] = useState('unknown');
  useEffect(() => {
    if (!enabled) return undefined;
    let sub = null;
    let cancelled = false;
    Accelerometer.isAvailableAsync().then(available => {
      if (!available || cancelled) return;
      Accelerometer.setUpdateInterval(250);
      sub = Accelerometer.addListener(a => setOrientation(phoneOrientation(a)));
    }).catch(() => {});
    return () => { cancelled = true; sub?.remove(); };
  }, [enabled]);
  return orientation;
}
