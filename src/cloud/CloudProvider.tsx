import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { canCompress } from './codec';
import { firebaseConfig } from './config';
import { CloudContext, type CloudState } from './context';
import type { CloudBackend, CloudUser } from './types';

const available = !!firebaseConfig && canCompress();

export function CloudProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<CloudBackend | null>(null);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [ready, setReady] = useState(!available);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load Firebase straight away, so the sign-in popup can open in the same tap
  // as the button (phones block popups that open after a delay).
  useEffect(() => {
    if (!available || !firebaseConfig) return;
    let stop = () => {};
    let cancelled = false;
    import('./firebase')
      .then(({ createFirebaseBackend }) => {
        if (cancelled) return;
        const b = createFirebaseBackend(firebaseConfig!);
        setBackend(b);
        stop = b.onUser((u) => {
          setUser(u);
          setReady(true);
        });
      })
      .catch(() => {
        setError('Cloud saves could not load. Check your connection.');
        setReady(true);
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  const value = useMemo<CloudState>(
    () => ({
      available,
      ready,
      user,
      backend: user ? backend : null,
      signingIn,
      error,
      signIn: () => {
        if (!backend) return;
        setError(null);
        setSigningIn(true);
        backend
          .signIn()
          .catch((e) => setError(e instanceof Error ? e.message : String(e)))
          .finally(() => setSigningIn(false));
      },
      signOut: () => {
        backend?.signOut().catch(() => undefined);
      },
    }),
    [ready, user, backend, signingIn, error],
  );

  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
}
