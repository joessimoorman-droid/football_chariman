import { NATIONS, NATION_IDS } from './nations';
import { generateName, type NameTaken } from './personNames';
import { SECONDARY } from './positions';
import type { Rng } from './rng';
import { wageFor } from './config';
import type { NationId, Personality, Player, Position, Trait } from './types';

export const SQUAD_TEMPLATE: Position[] = [
  'GK', 'GK',
  'CD', 'CD', 'CD', 'CD', 'LB', 'LB', 'RB', 'RB',
  'CDM', 'CDM', 'CM', 'CM', 'CAM', 'LM', 'RM',
  'LW', 'RW', 'ST', 'ST', 'ST',
];

const PERSONALITIES: Personality[] = ['Team player', 'Leader', 'Ego', 'Mercenary', 'Loyal', 'Hothead'];
const PERSONALITY_WEIGHTS = [30, 10, 15, 15, 15, 15];
const TRAITS: Trait[] = ['Leader', 'Injury prone', 'Iron man', 'Big game player', 'Late bloomer', 'Fan favourite'];

function pickNationality(rng: Rng, home: NationId): { nationality: string; language: string } {
  const r = rng.next();
  let nat: NationId | 'RoW' = home;
  if (r > 0.95) nat = 'RoW';
  else if (r > 0.85) nat = rng.pick(NATION_IDS.filter((n) => n !== home));
  if (nat === 'RoW') return { nationality: 'RoW', language: 'Other' };
  let language = NATIONS[nat].language;
  if (nat === 'BEL' && rng.chance(0.4)) language = 'French';
  return { nationality: nat, language };
}

function pickAge(rng: Rng): number {
  return Math.round(Math.min(36, Math.max(17, 25 + rng.normal() * 4.2)));
}

export interface PlayerSeed {
  id: number;
  clubId: number;
  nation: NationId;
  rating: number;
  position: Position;
  age?: number;
  /** Scouting region the player belongs to; defaults to the nation. */
  region?: string;
}

/** `taken` keeps the name unique at the club and, where possible, in the whole game. */
export function createPlayer(rng: Rng, seed: PlayerSeed, taken?: NameTaken): Player {
  const age = seed.age ?? pickAge(rng);
  const { nationality, language } =
    seed.region === 'RoW' ? { nationality: 'RoW', language: 'Other' } : pickNationality(rng, seed.nation);
  const name = generateName(rng, nationality, { gender: 'M', taken });
  const rating = Math.max(15, Math.min(95, seed.rating + rng.normal() * 4));
  let headroom = 0;
  if (age <= 20) headroom = rng.range(6, 28);
  else if (age <= 23) headroom = rng.range(3, 18);
  else if (age <= 26) headroom = rng.range(0, 7);
  const gem = age <= 21 && rng.chance(0.04) ? rng.range(10, 25) : 0;
  const potential = Math.min(97, rating + headroom + gem);

  const positions: Position[] = [seed.position];
  if (seed.position !== 'GK') {
    const extras = rng.shuffle([...SECONDARY[seed.position]]);
    if (rng.chance(0.55) && extras[0]) positions.push(extras[0]);
    if (rng.chance(0.15) && extras[1]) positions.push(extras[1]);
  }

  const traits: Trait[] = [];
  if (rng.chance(0.35)) traits.push(rng.pick(TRAITS));
  if (rng.chance(0.08)) {
    const t = rng.pick(TRAITS);
    if (!traits.includes(t)) traits.push(t);
  }
  if (traits.includes('Injury prone') && traits.includes('Iron man')) traits.splice(traits.indexOf('Iron man'), 1);

  return {
    id: seed.id,
    clubId: seed.clubId,
    firstName: name.first,
    lastName: name.last,
    age,
    nationality,
    language,
    positions,
    rating,
    potential,
    growthCurve: traits.includes('Late bloomer') ? rng.range(0.4, 1) : rng.range(-1, 1),
    personality: rng.weighted(PERSONALITIES, PERSONALITY_WEIGHTS),
    traits,
    fitness: 100,
    morale: 65,
    wage: Math.round(wageFor(rating) * rng.range(0.85, 1.2)),
    injuryWeeks: 0,
    banMatches: 0,
    yellows: 0,
    seasonApps: 0,
    seasonGoals: 0,
    seasonAssists: 0,
    seasonRatingSum: 0,
    expectedPlaytime: 0.5,
    recentStarts: 0,
    contractYears: age >= 32 ? rng.int(1, 2) : rng.int(1, 4),
    region: seed.region ?? seed.nation,
    bandSeed: rng.next(),
  };
}

/** Build a full squad around a target average rating. */
export function createSquad(rng: Rng, nextId: () => number, clubId: number, nation: NationId, avgRating: number, world?: Set<string>): Player[] {
  const club = new Set<string>();
  const squad = SQUAD_TEMPLATE.map((position, i) => {
    // First choices are a bit better than back-ups.
    const depthShift = i % 2 === 0 ? 2 : -2;
    const p = createPlayer(rng, { id: nextId(), clubId, nation, rating: avgRating + depthShift, position }, { club, world });
    club.add(fullName(p));
    return p;
  });
  setExpectations(squad);
  return squad;
}

/** Better players expect to start more often. */
export function setExpectations(squad: Player[]): void {
  const sorted = [...squad].sort((a, b) => b.rating - a.rating);
  sorted.forEach((p, i) => {
    const rank = i / Math.max(1, sorted.length - 1);
    let base = 0.9 - rank * 0.85;
    if (p.personality === 'Ego') base += 0.1;
    if (p.personality === 'Team player') base -= 0.05;
    p.expectedPlaytime = Math.max(0.05, Math.min(1, base));
  });
}

/**
 * Monthly growth or decline. Players grow towards their potential until about
 * 27, hold to about 30, then decline. Playing time and the training ground help.
 */
export function monthlyDevelopment(rng: Rng, p: Player, training: number, coach = 1): number {
  const peakStart = 26.5 + p.growthCurve * 2;
  const declineAge = 30 + p.growthCurve * 2;
  const before = p.rating;
  if (p.age < peakStart && p.rating < p.potential) {
    const play = 0.55 + 0.6 * Math.min(1, p.recentStarts / 2.5);
    const train = (0.75 + training * 0.05) * coach;
    const gap = p.potential - p.rating;
    p.rating += Math.max(0, gap * 0.045 * play * train + rng.normal() * 0.25);
    p.rating = Math.min(p.rating, p.potential);
  } else if (p.age >= declineAge) {
    const years = p.age - declineAge;
    p.rating -= Math.max(0, 0.15 + years * 0.12 + rng.normal() * 0.15);
  } else {
    p.rating += rng.normal() * 0.15;
  }
  p.rating = Math.max(10, Math.min(99, p.rating));
  return p.rating - before;
}

export function fullName(p: Player): string {
  return `${p.firstName} ${p.lastName}`;
}

export function shortPlayerName(p: Player): string {
  return `${p.firstName[0]}. ${p.lastName}`;
}

export function initials(p: Player): string {
  const last = p.lastName.split(' ').pop() ?? p.lastName;
  return (p.firstName[0] + last[0]).toUpperCase();
}

export function displayRating(r: number): number {
  return Math.round(r);
}
