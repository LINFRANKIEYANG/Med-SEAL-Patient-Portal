import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { initI18n } from '../lib/i18n';

/** Blocks the tree until i18n has resolved language and loaded resources. */
export function I18nGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    initI18n().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  // Dev: Fast Refresh often keeps i18n initialized with a stale language while this effect does not re-run.
  // Re-sync when the app returns to foreground so locale/bootstrap changes actually apply.
  useEffect(() => {
    if (!__DEV__) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void initI18n();
    });
    return () => sub.remove();
  }, []);

  if (!ready) return null;
  return <>{children}</>;
}
