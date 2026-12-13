import { APP_VERSION } from '../version';

/** Tiny version line at the bottom of a screen, to check which build is live. */
export function GameVersion() {
  return <p className="game-version">{APP_VERSION}</p>;
}
