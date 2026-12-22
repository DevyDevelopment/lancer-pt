// Keeps the phone from locking during a session. A locked phone pauses the web app,
// which would stop the camera and GPS. iPhone home screen apps support this from iOS 18.4.
import { useEffect } from 'react';

export function useKeepScreenOn() {
  useEffect(() => {
    if (!navigator.wakeLock) return undefined;
    let lock = null;
    let done = false;
    const request = async () => {
      if (done || document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (done) next.release(); else lock = next;
      } catch (e) {
        console.warn('[web] could not keep the screen on:', e.message);
      }
    };
    // The browser drops the lock whenever the app is hidden, so take it again on return.
    document.addEventListener('visibilitychange', request);
    request();
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release().catch(() => {});
    };
  }, []);
}
