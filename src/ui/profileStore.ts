// The chairman profile as the screens see it: one copy in memory, kept in step
// with the one stored on the device. A career that is open adds what it earns
// after every change, and the new achievements queue up for a banner.

import { useSyncExternalStore } from 'react';
import { checkAchievements } from '../game/achievements';
import { absorbCareer, emptyProfile, mergeProfiles, type ChairmanProfile } from '../game/profile';
import { loadProfile, saveProfile } from '../game/save';
import type { GameState } from '../game/types';

let profile: ChairmanProfile = emptyProfile();
let banners: string[] = [];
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
  // One write at a time, in order. The careers carry what they earned too, so a failed write loses nothing for good.
  saving = saving.then(() => saveProfile(next)).catch((e) => console.error('The chairman profile could not be saved', e));
}

/** Reads the profile stored on the device and joins it with anything earned before it arrived. */
export async function refreshProfile(): Promise<void> {
  try {
    const stored = await loadProfile();
    const merged = mergeProfiles(stored, profile);
    const grew = Object.keys(merged.achievements).length > Object.keys(stored.achievements).length || Object.keys(merged.titles).length > Object.keys(stored.titles).length;
    if (grew) store(merged);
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
 * profile. With `announce`, the ones new to the profile get a banner.
 */
export function absorb(g: GameState, announce: boolean): void {
  checkAchievements(g);
  const r = absorbCareer(profile, g, Date.now());
  if (r.profile === profile) return;
  if (announce && r.fresh.length) banners = [...banners, ...r.fresh];
  store(r.profile);
}

export function currentProfile(): ChairmanProfile {
  return profile;
}

export function useProfile(): ChairmanProfile {
  return useSyncExternalStore(subscribe, () => profile);
}

/** Achievement ids waiting for their banner, oldest first. */
export function useBanners(): string[] {
  return useSyncExternalStore(subscribe, () => banners);
}

export function dismissBanner(id: string): void {
  if (!banners.includes(id)) return;
  banners = banners.filter((b) => b !== id);
  emit();
}

export function clearBanners(): void {
  if (!banners.length) return;
  banners = [];
  emit();
}
