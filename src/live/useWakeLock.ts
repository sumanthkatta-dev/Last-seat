import { useCallback, useEffect, useRef, useState } from 'react';

// Keeps the screen on while sharing (browsers pause GPS on a locked screen).
// The lock is dropped whenever the tab is hidden, so we take it again on return.
export const useWakeLock = () => {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const sentinel = useRef<WakeLockSentinel | null>(null);
  const wanted = useRef(false);
  const [active, setActive] = useState(false);

  const acquire = useCallback(async () => {
    if (!supported) return false;
    try {
      const s = await navigator.wakeLock.request('screen');
      sentinel.current = s;
      s.addEventListener('release', () => setActive(false));
      setActive(true);
      return true;
    } catch {
      setActive(false);
      return false;
    }
  }, [supported]);

  const request = useCallback(() => {
    wanted.current = true;
    return acquire();
  }, [acquire]);

  const release = useCallback(async () => {
    wanted.current = false;
    try {
      await sentinel.current?.release();
    } catch {
      /* already released */
    }
    sentinel.current = null;
    setActive(false);
  }, []);

  useEffect(() => {
    const onVisible = () => {
      // The browser drops the lock whenever the tab is hidden; take it again on return.
      if (document.visibilityState === 'visible' && wanted.current) void acquire();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      wanted.current = false;
      void sentinel.current?.release().catch(() => undefined);
    };
  }, [acquire]);

  return { supported, active, request, release };
};
