import { useSyncExternalStore } from 'react';

/** Width at which the game switches from the phone layout to the desktop layout. Keep in step with index.css. */
export const DESKTOP_QUERY = '(min-width: 960px)';

function query(): MediaQueryList | undefined {
  return typeof window === 'undefined' ? undefined : window.matchMedia?.(DESKTOP_QUERY);
}

function subscribe(onChange: () => void): () => void {
  const mq = query();
  mq?.addEventListener('change', onChange);
  return () => mq?.removeEventListener('change', onChange);
}

/** True on wide screens, updating live when the window is resized. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => !!query()?.matches, () => false);
}
