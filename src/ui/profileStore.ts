// The chairman profile as the screens see it: one copy in memory, kept in step
// with the one stored on the device. A career that is open adds what it earns
// after every change; new achievements and unlocks queue up for a banner, and a
// new pick of a nation asks to be spent.

import { useSyncExternalStore } from 'react';
import { achievement, checkAchievements } from '../game/achievements';
import { NATIONS } from '../game/nations';
import { absorbCareer, emptyProfile, hardOpen, mergeProfiles, picksLeft, resetProfile, unlockNation, type ChairmanProfile } from '../game/profile';
import { loadProfile, saveProfile } from '../game/save';
import type { GameState, NationId } from '../game/types';

/** A short message that drops in from the top of the screen. */
export interface Banner {
  key: string;
  /** Small line above the name, such as "Achievement earned". */
  top: string;
  name: string;
  how: string;
}

let profile: ChairmanProfile = emptyProfile();
let banners: Banner[] = [];
let pickPrompt = false;
const listeners = new Set<() => void>();
let saving: Promise<void> = Promise.resolve();

function emit(): void {
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

function store(next: ChairmanProfile): void {
  profile = next;
  emit();
  // One write at a time, in order. The careers carry what they earned too, so a failed write loses little.
  saving = saving.then(() => saveProfile(next)).catch((e) => console.error('The chairman profile could not be saved', e));
}

/** Reads the profile stored on the device and joins it with anything earned before it arrived. */
export async function refreshProfile(): Promise<void> {
  try {
    const stored = await loadProfile();
    const merged = mergeProfiles(stored, profile);
    if (JSON.stringify(merged) !== JSON.stringify(stored)) store(merged);
    else {
      profile = merged;
      emit();
    }
  } catch (e) {
    console.error('The chairman profile could not be read', e);
  }
}

/**
 * Checks the open career for achievements and adds what it has earned to the
 * profile. With `announce`, what is new to the profile gets a banner, and a
 * new pick of a nation asks to be spent.
 */
export function absorb(g: GameState, announce: boolean): void {
  checkAchievements(g);
  const before = profile;
  const r = absorbCareer(before, g, Date.now());
  if (r.profile === before) return;
  if (announce) {
    const add: Banner[] = [];
    if (hardOpen(r.profile, g.nation) && !hardOpen(before, g.nation)) {
      const n = NATIONS[g.nation];
      add.push({ key: `hard-${g.nation}`, top: 'Unlocked', name: `Hard mode in ${n.name}`, how: `You won the ${n.tiers[0].name} on Normal. New careers there can be played on Hard.` });
    }
    for (const id of r.fresh) {
      const a = achievement(id);
      if (a) add.push({ key: a.id, top: 'Achievement earned', name: a.name, how: a.how });
    }
    if (add.length) banners = [...banners, ...add];
    if (picksLeft(r.profile) > picksLeft(before)) pickPrompt = true;
  }
  store(r.profile);
}

/** Spends a pick on a locked nation. */
export function unlock(nation: NationId): void {
  const next = unlockNation(profile, nation);
  if (picksLeft(next) === 0) pickPrompt = false;
  if (next !== profile) store(next);
  else emit();
}

/** Starts the chairman profile again from nothing. Careers already on the device stop counting toward it. */
export function reset(): void {
  banners = [];
  pickPrompt = false;
  store(resetProfile(Date.now()));
}

export function currentProfile(): ChairmanProfile {
  return profile;
}

export function useProfile(): ChairmanProfile {
  return useSyncExternalStore(subscribe, () => profile);
}

/** Banners waiting their turn, oldest first. */
export function useBanners(): Banner[] {
  return useSyncExternalStore(subscribe, () => banners);
}

export function dismissBanner(key: string): void {
  if (!banners.some((b) => b.key === key)) return;
  banners = banners.filter((b) => b.key !== key);
  emit();
}

export function clearBanners(): void {
  if (!banners.length) return;
  banners = [];
  emit();
}

/** A pick of a nation was just earned and has not been spent or put off. */
export function usePickPrompt(): boolean {
  return useSyncExternalStore(subscribe, () => pickPrompt);
}

export function dismissPickPrompt(): void {
  if (!pickPrompt) return;
  pickPrompt = false;
  emit();
}
