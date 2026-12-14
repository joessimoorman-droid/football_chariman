import type { GameState } from './types';
import type { NameTaken } from './personNames';

// Which full names are already in use, so new people get names of their own.
// The league-wide set is built once per loaded game and grows as people are
// created; a club's names are read fresh because players move between clubs.

const worldCache = new WeakMap<GameState, Set<string>>();

/** Manager names can carry a role in brackets, e.g. "Tom Ellis (caretaker)". */
export function personKey(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** Every person's full name in the game, read fresh from the save. */
export function collectNames(state: GameState): Set<string> {
  const set = new Set<string>();
  const cc = state.continental;
  if (state.chairmanName) set.add(state.chairmanName.trim());
  for (const p of Object.values(state.players)) set.add(`${p.firstName} ${p.lastName}`);
  for (const p of Object.values(cc?.foreignPlayers ?? {})) set.add(`${p.firstName} ${p.lastName}`);
  for (const m of Object.values(state.managers)) set.add(personKey(m.name));
  for (const m of Object.values(cc?.foreignManagers ?? {})) set.add(personKey(m.name));
  for (const s of [...(state.staff ?? []), ...(state.staffMarket ?? [])]) set.add(personKey(s.name));
  return set;
}

/** Every person's full name in the game: players, managers and staff, at home and in the continental cup. Cached per game. */
export function worldNames(state: GameState): Set<string> {
  let set = worldCache.get(state);
  if (!set) {
    set = collectNames(state);
    worldCache.set(state, set);
  }
  return set;
}

/** Forget the cached names, e.g. after people were renamed. */
export function resetNameCache(state: GameState): void {
  worldCache.delete(state);
}

/** Full names of the players at a club (academy included). */
export function clubNames(state: GameState, clubId: number): Set<string> {
  const set = new Set<string>();
  if (!clubId) return set;
  const foreign = state.continental?.foreignPlayers;
  for (const list of [state.players, foreign ?? {}]) for (const p of Object.values(list)) if (p.clubId === clubId) set.add(`${p.firstName} ${p.lastName}`);
  return set;
}

/** The names a new player at this club (0 for none) must or should avoid. */
export function nameTaken(state: GameState, clubId = 0): NameTaken {
  return { club: clubNames(state, clubId), world: worldNames(state) };
}
