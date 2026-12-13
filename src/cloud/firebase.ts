// Loaded only when cloud saves are configured, so the game itself stays small.
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getRedirectResult,
  connectAuthEmulator,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { Bytes, collection, connectFirestoreEmulator, doc, getDocs, getFirestore, runTransaction } from 'firebase/firestore/lite';
import type { firebaseConfig } from './config';
import type { CloudBackend, CloudMeta } from './types';

const FORMAT = 1;

function friendly(e: unknown): Error {
  const code = (e as { code?: string })?.code ?? '';
  if (code === 'auth/unauthorized-domain')
    return new Error('Google sign-in is not allowed from this address yet. Add it under Authentication, Settings, Authorized domains in Firebase.');
  if (code === 'auth/network-request-failed' || code === 'unavailable') return new Error('No connection to the cloud right now.');
  if (code === 'permission-denied') return new Error('The cloud refused access to these saves. Check the Firestore rules.');
  if (code === 'unauthenticated') return new Error('You are signed out. Sign in again to use cloud saves.');
  if (code === 'resource-exhausted') return new Error('The cloud save limit for today has been reached. Try again tomorrow.');
  return e instanceof Error ? e : new Error(String(e));
}

async function wrap<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    throw friendly(e);
  }
}

export function createFirebaseBackend(config: NonNullable<typeof firebaseConfig>): CloudBackend {
  const app = initializeApp(config);
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const db = getFirestore(app);
  // For local testing only: `VITE_FIREBASE_EMULATOR=1 npm run dev` talks to the Firebase emulators.
  if (import.meta.env.VITE_FIREBASE_EMULATOR) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8085);
  }
  // Finishes a sign-in that had to fall back to a full-page redirect.
  getRedirectResult(auth).catch(() => undefined);

  const uid = () => {
    const u = auth.currentUser;
    if (!u) throw new Error('You are signed out. Sign in again to use cloud saves.');
    return u.uid;
  };
  const careerRef = (careerId: string) => doc(db, 'users', uid(), 'careers', careerId);
  const partRef = (careerId: string, i: number) => doc(db, 'users', uid(), 'careers', careerId, 'parts', String(i));

  return {
    onUser(cb) {
      return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName || u.email || 'Google account' } : null));
    },

    async signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        const code = (e as { code?: string })?.code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          await wrap(() => signInWithRedirect(auth, provider));
          return;
        }
        throw friendly(e);
      }
    },

    async signOut() {
      await signOut(auth);
    },

    list: () =>
      wrap(async () => {
        const snap = await getDocs(collection(db, 'users', uid(), 'careers'));
        return snap.docs.map((d) => d.data() as CloudMeta).filter((m) => m && m.careerId && m.rev > 0);
      }),

    download: (careerId) =>
      wrap(() =>
        runTransaction(db, async (tx) => {
          const metaSnap = await tx.get(careerRef(careerId));
          if (!metaSnap.exists()) throw new Error('That career is no longer in the cloud.');
          const meta = metaSnap.data() as CloudMeta;
          const parts: Uint8Array[] = [];
          for (let i = 0; i < meta.parts; i++) {
            const p = await tx.get(partRef(careerId, i));
            const data = p.data() as { rev: number; data: Bytes } | undefined;
            if (!data || data.rev !== meta.rev) throw new Error('The cloud copy of that career is incomplete. Try again in a moment.');
            parts.push(data.data.toUint8Array());
          }
          return { meta, parts };
        }),
      ),

    upload: (meta, parts, expectedRev) =>
      wrap(() =>
        runTransaction(db, async (tx) => {
          const ref = careerRef(meta.careerId);
          const snap = await tx.get(ref);
          const current = snap.exists() ? (snap.data() as CloudMeta) : undefined;
          if (expectedRev !== 'force' && current && current.rev !== expectedRev) return { ok: false as const, cloud: current };
          const rev = (current?.rev ?? 0) + 1;
          parts.forEach((p, i) => tx.set(partRef(meta.careerId, i), { rev, data: Bytes.fromUint8Array(p) }));
          for (let i = parts.length; i < (current?.parts ?? 0); i++) tx.delete(partRef(meta.careerId, i));
          const card: CloudMeta & { format: number } = { ...meta, rev, parts: parts.length, uploadedAt: Date.now(), format: FORMAT };
          tx.set(ref, card);
          return { ok: true as const, rev };
        }),
      ),

    remove: (careerId) =>
      wrap(() =>
        runTransaction(db, async (tx) => {
          const ref = careerRef(careerId);
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const meta = snap.data() as CloudMeta;
          for (let i = 0; i < meta.parts; i++) tx.delete(partRef(careerId, i));
          tx.delete(ref);
        }),
      ),
  };
}
