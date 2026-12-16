// The chairman profile: what one player has achieved across all their careers.
// It keeps the achievements, the top-tier titles by nation, and which nations
// and difficulties are open for a new career:
//
// - The first career opens the nation it starts in.
// - The first time a career reaches the top tier in a nation, on any
//   difficulty, the chairman gets one pick of a nation to unlock.
// - A top-tier title on Normal opens Hard mode for that nation.
//
// The profile lives on the device beside the saves (save.ts) and only ever
// grows, so two copies merge by keeping everything from both. A career carries
// what it earned in its save, which is how progress travels in a backup file or
// a cloud save: opening the career on another device adds it to that device's
// profile. Locks are for the setup screens only: the engine plays any nation.

import { ACHIEVEMENTS, careerAchievements, type ProfileFacts } from './achievements';
import { NATION_IDS } from './nations';
import type { GameState } from './types';

/** When and where something was first earned. */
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
  easy?: EarnedMark;
  normal?: EarnedMark;
  hard?: EarnedMark;
}

/** How far the chairman has come in a nation, lowest first. */
export type NationState = 'locked' | 'open' | 'reached' | 'normal' | 'hard';

export interface ChairmanProfile {
  version: 1;
  /** Achievement id -> first time it was earned. */
  achievements: Record<string, EarnedMark>;
  /** Nation id -> top-tier titles won there. */
  titles: Record<string, NationTitles>;
  /** Nations open for a new career, in the order they were opened. Empty until the first career starts. */
  nations: string[];
  /** Nation id -> first time a career there reached the top tier. Each one gives a pick of a new nation. */
  reached: Record<string, EarnedMark>;
  /** Real time of the last reset. Careers the profile first saw before it no longer count. */
  resetAt?: number;
}

export function emptyProfile(): ChairmanProfile {
  return { version: 1, achievements: {}, titles: {}, nations: [], reached: {} };
}

/** A stored profile, or an empty one if what was stored is not a profile. */
export function readProfile(stored: unknown): ChairmanProfile {
  const p = stored as Partial<ChairmanProfile> | undefined;
  if (!p || typeof p !== 'object' || typeof p.achievements !== 'object' || !p.achievements) return emptyProfile();
  return {
    version: 1,
    achievements: { ...p.achievements },
    titles: { ...(p.titles ?? {}) },
    nations: Array.isArray(p.nations) ? [...p.nations] : [],
    reached: { ...(p.reached ?? {}) },
    ...(p.resetAt ? { resetAt: p.resetAt } : {}),
  };
}

const earlier = (a: EarnedMark | undefined, b: EarnedMark | undefined) => (!a ? b : !b ? a : b.at < a.at ? b : a);

function mergeMarks(a: Record<string, EarnedMark>, b: Record<string, EarnedMark>): Record<string, EarnedMark> {
  const out: Record<string, EarnedMark> = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) out[id] = earlier(a[id], b[id])!;
  return out;
}

/** Everything from both profiles. Where both have the same entry, the earlier one stays. */
export function mergeProfiles(a: ChairmanProfile, b: ChairmanProfile): ChairmanProfile {
  const out = emptyProfile();
  out.achievements = mergeMarks(a.achievements, b.achievements);
  out.reached = mergeMarks(a.reached, b.reached);
  for (const n of new Set([...Object.keys(a.titles), ...Object.keys(b.titles)])) {
    const t: NationTitles = {};
    for (const key of ['easy', 'normal', 'hard'] as const) {
      const mark = earlier(a.titles[n]?.[key], b.titles[n]?.[key]);
      if (mark) t[key] = mark;
    }
    out.titles[n] = t;
  }
  out.nations = [...new Set([...a.nations, ...b.nations])];
  const resetAt = Math.max(a.resetAt ?? 0, b.resetAt ?? 0);
  if (resetAt) out.resetAt = resetAt;
  return out;
}

/** An empty profile that leaves out every career seen so far. */
export function resetProfile(now: number): ChairmanProfile {
  return { ...emptyProfile(), resetAt: now };
}

export function profileFacts(profile: ChairmanProfile, nations: string[] = NATION_IDS): ProfileFacts {
  const won = Object.entries(profile.titles);
  return {
    nations,
    titles: won.filter(([, t]) => t.easy || t.normal || t.hard).map(([n]) => n),
    normalTitles: won.filter(([, t]) => t.normal || t.hard).map(([n]) => n),
    hardTitles: won.filter(([, t]) => t.hard).map(([n]) => n),
  };
}

/** How many of the game's achievements the profile has. */
export function earnedCount(profile: ChairmanProfile): number {
  return ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;
}

// ---------- league unlocking ----------

/** No career has been started yet: the first one may start in any nation. */
export function firstStart(profile: ChairmanProfile): boolean {
  return profile.nations.length === 0;
}

/** Whether a new career may start in this nation. */
export function nationOpen(profile: ChairmanProfile, nation: string): boolean {
  return firstStart(profile) || profile.nations.includes(nation);
}

/** Whether a new career in this nation may be played on Hard: the title there has been won on Normal (or Hard). */
export function hardOpen(profile: ChairmanProfile, nation: string): boolean {
  const t = profile.titles[nation];
  return !!(t?.normal || t?.hard);
}

export function nationState(profile: ChairmanProfile, nation: string): NationState {
  const t = profile.titles[nation];
  if (t?.hard) return 'hard';
  if (t?.normal) return 'normal';
  if (profile.reached[nation]) return 'reached';
  return profile.nations.includes(nation) ? 'open' : 'locked';
}

/** Nations that cannot start a career yet. Before the first career nothing is locked. */
export function lockedNations(profile: ChairmanProfile, nations: string[] = NATION_IDS): string[] {
  return firstStart(profile) ? [] : nations.filter((n) => !profile.nations.includes(n));
}

/**
 * Nations the chairman may still unlock: one for every nation where a career
 * reached the top tier, less the ones already spent. The first nation was free.
 */
export function picksLeft(profile: ChairmanProfile, nations: string[] = NATION_IDS): number {
  const earned = Object.keys(profile.reached).length;
  const spent = Math.max(0, profile.nations.length - 1);
  return Math.max(0, Math.min(earned - spent, lockedNations(profile, nations).length));
}

/** Spends a pick on a locked nation. Returns the same profile if there is no pick or the nation is already open. */
export function unlockNation(profile: ChairmanProfile, nation: string, nations: string[] = NATION_IDS): ChairmanProfile {
  if (picksLeft(profile, nations) <= 0 || !nations.includes(nation) || profile.nations.includes(nation)) return profile;
  return { ...profile, nations: [...profile.nations, nation] };
}

// ---------- taking in a career ----------

/**
 * Adds what a career has earned to the profile: its achievements, its title,
 * the top tier it reached, and its nation if it is the chairman's first. Then
 * looks at the achievements that span careers. Returns the profile (a new one
 * if anything changed) and the achievement ids that are new to it.
 *
 * A career the profile first saw before its last reset adds nothing.
 */
export function absorbCareer(profile: ChairmanProfile, state: GameState, now: number, nations: string[] = NATION_IDS): { profile: ChairmanProfile; fresh: string[] } {
  const kept = careerAchievements(state);
  kept.since ??= state.savedAt > 0 ? state.savedAt : now;
  if (kept.since < (profile.resetAt ?? 0)) return { profile, fresh: [] };

  const earned = kept.earned;
  const club = state.clubs[state.playerClubId]?.name ?? '';
  const mark = (season: number): EarnedMark => ({ at: now, club, nation: state.nation, season });
  const out: ChairmanProfile = { ...profile, achievements: { ...profile.achievements }, titles: { ...profile.titles }, reached: { ...profile.reached } };
  const fresh: string[] = [];
  let changed = false;

  // The first career opens its nation.
  if (firstStart(out)) {
    out.nations = [state.nation];
    changed = true;
  }

  for (const a of ACHIEVEMENTS) {
    const e = earned[a.id];
    if (!e || out.achievements[a.id]) continue;
    out.achievements[a.id] = mark(e.season);
    fresh.push(a.id);
    changed = true;
  }

  // Reaching the top tier in a nation gives a pick, once per nation.
  const top = earned.top_flight;
  if (top && !out.reached[state.nation]) {
    out.reached[state.nation] = mark(top.season);
    changed = true;
  }

  // A top-tier title is kept per nation and difficulty.
  const title = earned.champions;
  if (title) {
    const key = state.difficulty === 'Hard' ? 'hard' : state.difficulty === 'Easy' ? 'easy' : 'normal';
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
