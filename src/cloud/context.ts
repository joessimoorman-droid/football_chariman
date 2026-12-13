import { createContext, useContext } from 'react';
import type { CloudBackend, CloudUser } from './types';

export interface CloudState {
  /** Cloud saves are set up for this game and this browser can use them. */
  available: boolean;
  /** The sign-in state is known. */
  ready: boolean;
  user: CloudUser | null;
  /** Set once the player is signed in. */
  backend: CloudBackend | null;
  signingIn: boolean;
  error: string | null;
  signIn: () => void;
  signOut: () => void;
}

export const CloudContext = createContext<CloudState>({
  available: false,
  ready: true,
  user: null,
  backend: null,
  signingIn: false,
  error: null,
  signIn: () => undefined,
  signOut: () => undefined,
});

export const useCloud = () => useContext(CloudContext);
