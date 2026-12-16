// The chairman profile: what one player has achieved across all their careers.
// It lives on the device beside the saves (save.ts) and only ever grows, so
// two copies merge by keeping everything from both.
//
// A career carries its own achievements in its save, which is how they travel
// in a backup file or a cloud save: opening the career on another device adds
// them to that device's profile.

import { ACHIEVEMENTS, countsOn, type ProfileFacts } from './achievements';
import { NATION_IDS } from './nations';
import type { GameState } from './types';

/** When and where an achievement was first earned. */
export interface EarnedMark {
  /** Real time it was added to the profile, in milliseconds. */
  at: number;
  club: string;
  nation: string;
  /** Game season it was earned in. */
  season: number;
}

/** Top-tier titles in one nation, by the difficulty they were won on. */
export interface NationTitles {
  normal?: EarnedMark;
  hard?: EarnedMark;
}

export interface ChairmanProfile {
  version: 1;
  /** Achievement id -> first time it was earned. */
  achievements: Record<string, EarnedMark>;
  /** Nation id -> top-tier titles won there. Easy titles are not kept. */
  titles: Record<string, NationTitles>;
}

export function emptyProfile(): ChairmanProfile {
  return { version: 1, achievements: {}, titles: {} };
}

/** A stored profile, or an empty one if what was stored is not a profile. */
export function readProfile(stored: unknown): ChairmanProfile {
  const p = stored as Partial<ChairmanProfile> | undefined;
  if (!p || typeof p !== 'object' || typeof p.achievements !== 'object' || !p.achievements) return emptyProfile();
  return { version: 1, achievements: { ...p.achievements }, titles: { ...(p.titles ?? {}) } };
}

const earlier = (a: EarnedMark | undefined, b: EarnedMark | undefined) => (!a ? b : !b ? a : b.at < a.at ? b : a);

/** Everything from both profiles. Where both have the same entry, the earlier one stays. */
export function mergeProfiles(a: ChairmanProfile, b: ChairmanProfile): ChairmanProfile {
  const out = emptyProfile();
  for (const id of new Set([...Object.keys(a.achievements), ...Object.keys(b.achievements)])) {
    out.achievements[id] = earlier(a.achievements[id], b.achievements[id])!;
  }
  for (const n of new Set([...Object.keys(a.titles), ...Object.keys(b.titles)])) {
    const normal = earlier(a.titles[n]?.normal, b.titles[n]?.normal);
    const hard = earlier(a.titles[n]?.hard, b.titles[n]?.hard);
    out.titles[n] = { ...(normal ? { normal } : {}), ...(hard ? { hard } : {}) };
  }
  return out;
}

export function profileFacts(profile: ChairmanProfile, nations: string[] = NATION_IDS): ProfileFacts {
  const won = Object.entries(profile.titles);
  return {
    nations,
    titles: won.filter(([, t]) => t.normal || t.hard).map(([n]) => n),
    hardTitles: won.filter(([, t]) => t.hard).map(([n]) => n),
  };
}

/** How many of the game's achievements the profile has. */
export function earnedCount(profile: ChairmanProfile): number {
  return ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;
}

/**
 * Adds what a career has earned to the profile, then looks at the achievements
 * that span careers. Returns the profile (a new one if anything changed) and
 * the ids that are new to it.
 */
export function absorbCareer(profile: ChairmanProfile, state: GameState, now: number, nations: string[] = NATION_IDS): { profile: ChairmanProfile; fresh: string[] } {
  const earned = state.achievements?.earned ?? {};
  const club = state.clubs[state.playerClubId]?.name ?? '';
  const mark = (season: number): EarnedMark => ({ at: now, club, nation: state.nation, season });
  const out: ChairmanProfile = { version: 1, achievements: { ...profile.achievements }, titles: { ...profile.titles } };
  const fresh: string[] = [];
  let changed = false;

  for (const a of ACHIEVEMENTS) {
    const e = earned[a.id];
    if (!e || out.achievements[a.id] || !countsOn(a, state.difficulty)) continue;
    out.achievements[a.id] = mark(e.season);
    fresh.push(a.id);
    changed = true;
  }

  // A top-tier title on Normal or Hard is kept per nation.
  const title = earned.champions;
  if (title && state.difficulty !== 'Easy') {
    const key = state.difficulty === 'Hard' ? 'hard' : 'normal';
    if (!out.titles[state.nation]?.[key]) {
      out.titles[state.nation] = { ...out.titles[state.nation], [key]: mark(title.season) };
      changed = true;
    }
  }

  const facts = profileFacts(out, nations);
  for (const a of ACHIEVEMENTS) {
    if (!a.profile || out.achievements[a.id] || !a.profile(facts)) continue;
    out.achievements[a.id] = mark(state.season);
    fresh.push(a.id);
    changed = true;
  }
  return { profile: changed ? out : profile, fresh };
}
