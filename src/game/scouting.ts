import { TIER_QUALITY } from './config';
import { NATIONS, NATION_IDS } from './nations';
import { NAME_POOLS } from './names';
import { nameTaken } from './nameRegistry';
import { createPlayer } from './players';
import { ALL_POSITIONS } from './positions';
import type { Rng } from './rng';
import { bestStars, staffOf } from './staff';
import type { GameState, NationId, Player, ScoutAssignment, ScoutFilters } from './types';

export const ROW = 'RoW';
export const POOL_SIZE = 40;
export const HOME_FREE_AGENTS = 15;
export const FOREIGN_FREE_AGENTS = 4;
/** Players this good are known to everyone, scouted or not. */
export const FAMOUS_RATING = 78;

export function regions(state: GameState): string[] {
  return [state.nation, ...NATION_IDS.filter((n) => n !== state.nation), ROW];
}

export function regionName(region: string): string {
  return region === ROW ? 'Rest of World' : NATIONS[region as NationId].name;
}

/** Weekly cost of keeping a scout in a region. */
export function regionCost(state: GameState, region: string): number {
  const base = region === state.nation ? 250 : region === ROW ? 1100 : 700;
  return Math.round((base * NATIONS[state.nation].money) / 10) * 10;
}

export function filterCount(f: ScoutFilters): number {
  return [f.position, f.maxAge, f.minRating, f.maxFee].filter((v) => v !== undefined).length;
}

/** Weeks before a scout's first report: one, plus one for every filter. */
export function searchWeeks(f: ScoutFilters): number {
  return 1 + filterCount(f);
}

export function assignScout(state: GameState, scoutId: number, region: string, filters: ScoutFilters): void {
  state.scouting.assignments = state.scouting.assignments.filter((a) => a.scoutId !== scoutId);
  state.scouting.assignments.push({ scoutId, region, filters, weeksLeft: searchWeeks(filters) });
}

export function unassignScout(state: GameState, scoutId: number): void {
  state.scouting.assignments = state.scouting.assignments.filter((a) => a.scoutId !== scoutId);
}

export function coveredRegions(state: GameState): Set<string> {
  return new Set(state.scouting.assignments.map((a) => a.region));
}

function coverStars(state: GameState, region: string): number {
  const ids = new Set(state.scouting.assignments.filter((a) => a.region === region).map((a) => a.scoutId));
  return Math.max(0, ...staffOf(state, 'Scout').filter((s) => ids.has(s.id)).map((s) => s.stars));
}

export interface Band {
  lo: number;
  hi: number;
  potLo: number;
  potHi: number;
  exact: boolean;
}

const WIDTH = [18, 14, 10, 7, 4, 2];

/**
 * What you believe about a player's rating and potential. Your own players are
 * exact. Everyone else is a band that narrows with better scouts and more weeks
 * of watching.
 */
export function band(state: GameState, p: Player): Band {
  if (p.clubId === state.playerClubId) {
    const r = Math.round(p.rating);
    const pot = Math.round(p.potential);
    // You know your own players' ability, but potential is still a judgement.
    const pw = Math.max(2, 12 - bestStars(state, 'Head of Youth') * 2);
    const potLo = Math.max(r, Math.round(pot - pw * p.bandSeed));
    return { lo: r, hi: r, potLo, potHi: Math.max(potLo, potLo + pw), exact: true };
  }
  const known = state.scouting.known[p.id];
  const stars = known?.stars ?? 0;
  const weeks = known?.weeksWatched ?? 0;
  const w = Math.max(stars >= 5 ? 0 : 1, WIDTH[stars] - weeks * 1.2);
  const lo = clamp(Math.round(p.rating - w * p.bandSeed));
  const hi = clamp(lo + Math.round(w));
  const pw = Math.max(stars >= 5 ? 5 : 3, w * 0.9 + 3);
  const seed2 = (p.bandSeed * 7.31) % 1;
  const potLo = Math.max(lo, clamp(Math.round(p.potential - pw * seed2)));
  const potHi = clamp(Math.max(potLo, potLo + Math.round(pw)));
  // Everyone knows a 30-year-old won't get much better.
  if (p.age >= 30) return { lo, hi, potLo: lo, potHi: hi, exact: false };
  return { lo, hi, potLo, potHi, exact: false };
}

function clamp(n: number): number {
  return Math.max(1, Math.min(99, n));
}

export function bandMid(b: Band): number {
  return (b.lo + b.hi) / 2;
}

export function bandText(b: Band): string {
  return b.lo === b.hi ? String(b.lo) : `${b.lo}–${b.hi}`;
}

export function potentialText(b: Band): string {
  return b.potLo === b.potHi ? String(b.potLo) : `${b.potLo}–${b.potHi}`;
}

/** Players you can see in the market: everyone your scouts found, plus famous names. */
export function visiblePlayers(state: GameState): Player[] {
  const out: Player[] = [];
  for (const p of Object.values(state.players)) {
    if (p.clubId === state.playerClubId) continue;
    if (state.scouting.known[p.id] || p.rating >= FAMOUS_RATING) out.push(p);
  }
  return out;
}

export function clubLabel(state: GameState, p: Player): string {
  if (p.clubId > 0) return state.clubs[p.clubId]?.name ?? 'Unknown';
  if (p.abroadClub) return p.abroadClub;
  return 'Free agent';
}

const ROW_TOWNS = ['Meridia', 'Nordvale', 'Kasrani', 'Port Ulan', 'Tirvana', 'Belmora', 'Ostrava Nova', 'San Corvo', 'Valdane', 'Akoru', 'Lindmark', 'Zelany'];
const ROW_PATTERNS = ['FC {T}', 'Sporting {T}', '{T} United', 'Atlético {T}', 'Dinamo {T}', 'Real {T}'];

function foreignClub(rng: Rng, region: string): string {
  if (region === ROW) return rng.pick(ROW_PATTERNS).replace('{T}', rng.pick(ROW_TOWNS));
  const pool = NAME_POOLS[region as NationId];
  const town = rng.pick(pool.townStart) + rng.pick(pool.townEnd);
  return rng.pick(pool.clubPatterns).replace('{T}', town);
}

/** Top up each foreign region with players at fictional clubs, plus a few free agents at home. */
export function topUpPools(state: GameState, rng: Rng): void {
  const taken = nameTaken(state);
  const counts = new Map<string, number>();
  const freeByRegion = new Map<string, number>();
  for (const p of Object.values(state.players)) {
    if (p.clubId !== 0) continue;
    if (p.abroadClub) counts.set(p.region, (counts.get(p.region) ?? 0) + 1);
    else freeByRegion.set(p.region, (freeByRegion.get(p.region) ?? 0) + 1);
  }
  const freeAgents = freeByRegion.get(state.nation) ?? 0;
  for (const region of regions(state)) {
    if (region === state.nation) continue;
    const strength = region === ROW ? -3 : NATIONS[region as NationId].strength;
    for (let i = counts.get(region) ?? 0; i < POOL_SIZE; i++) {
      const tier = rng.weighted([1, 2, 3, 4], [1, 2, 3, 3]);
      const p = createPlayer(rng, {
        id: state.nextId++,
        clubId: 0,
        nation: region === ROW ? state.nation : (region as NationId),
        region,
        position: rng.pick(ALL_POSITIONS),
        rating: TIER_QUALITY[tier] + strength,
      }, taken);
      p.abroadClub = foreignClub(rng, region);
      p.abroadTier = tier;
      state.players[p.id] = p;
    }
    // A few out-of-contract players in every region.
    for (let i = freeByRegion.get(region) ?? 0; i < FOREIGN_FREE_AGENTS; i++) {
      const p = createPlayer(rng, {
        id: state.nextId++,
        clubId: 0,
        nation: region === ROW ? state.nation : (region as NationId),
        region,
        position: rng.pick(ALL_POSITIONS),
        rating: TIER_QUALITY[rng.int(2, 5)] + strength - 3,
        age: rng.chance(0.5) ? rng.int(28, 34) : undefined,
      }, taken);
      p.contractYears = 0;
      p.freeSince = state.season;
      state.players[p.id] = p;
    }
  }
  for (let i = freeAgents; i < HOME_FREE_AGENTS; i++) {
    const p = createPlayer(rng, {
      id: state.nextId++,
      clubId: 0,
      nation: state.nation,
      position: rng.pick(ALL_POSITIONS),
      rating: TIER_QUALITY[rng.int(2, 5)] + NATIONS[state.nation].strength - 3,
      age: rng.chance(0.5) ? rng.int(28, 34) : undefined,
    }, taken);
    p.contractYears = 0;
    p.freeSince = state.season;
    state.players[p.id] = p;
  }
}

function matches(state: GameState, p: Player, f: ScoutFilters, fee: (p: Player) => number): boolean {
  if (f.position && !p.positions.includes(f.position)) return false;
  if (f.maxAge !== undefined && p.age > f.maxAge) return false;
  if (f.minRating !== undefined && p.rating < f.minRating) return false;
  if (f.maxFee !== undefined && fee(p) > f.maxFee) return false;
  return p.clubId !== state.playerClubId;
}

/**
 * One week of scouting: scouts with a finished search send a report of new
 * names, and shortlisted players in covered regions get watched more closely.
 * Returns the news lines.
 */
export function scoutingWeek(state: GameState, rng: Rng, fee: (p: Player) => number, targetLevel: number): string[] {
  const lines: string[] = [];
  const scouts = new Map(staffOf(state, 'Scout').map((s) => [s.id, s]));
  state.scouting.assignments = state.scouting.assignments.filter((a) => scouts.has(a.scoutId));

  for (const a of state.scouting.assignments) {
    a.weeksLeft--;
    if (a.weeksLeft > 0) continue;
    const scout = scouts.get(a.scoutId)!;
    const found = scoutReport(state, rng, a, scout.stars, fee, targetLevel);
    a.weeksLeft = searchWeeks(a.filters);
    if (found.length) lines.push(`${scout.name} (${regionName(a.region)}) recommends ${found.map((p) => `${p.firstName} ${p.lastName}`).join(', ')}.`);
    else lines.push(`${scout.name} found nobody new in ${regionName(a.region)} who fits the brief.`);
  }

  const shortlist = new Set(state.scouting.shortlist);
  for (const k of Object.values(state.scouting.known)) {
    const p = state.players[k.playerId];
    if (!p || p.clubId === state.playerClubId) {
      delete state.scouting.known[k.playerId];
      continue;
    }
    if (!shortlist.has(p.id)) continue;
    let stars = coverStars(state, p.region);
    // Listed players and free agents are easy to watch: any scout can check them from afar, a star less sharply.
    if (stars === 0 && (p.listed || (p.clubId === 0 && !p.abroadClub))) stars = Math.max(0, Math.max(0, ...staffOf(state, 'Scout').map((s) => s.stars)) - 1) || (staffOf(state, 'Scout').length ? 1 : 0);
    if (stars > 0) {
      k.weeksWatched++;
      k.stars = Math.max(k.stars, stars);
    }
  }
  state.scouting.shortlist = state.scouting.shortlist.filter((id) => state.players[id] && state.players[id].clubId !== state.playerClubId);
  return lines;
}

function scoutReport(state: GameState, rng: Rng, a: ScoutAssignment, stars: number, fee: (p: Player) => number, targetLevel: number): Player[] {
  const pool = Object.values(state.players).filter(
    (p) => p.region === a.region && !state.scouting.known[p.id] && matches(state, p, a.filters, fee),
  );
  const count = Math.min(pool.length, 1 + Math.ceil(stars / 2));
  const picked: Player[] = [];
  for (let i = 0; i < count; i++) {
    // Scouts look for players around the level the club can use, better scouts more precisely.
    const spread = 14 - stars * 1.5;
    const weights = pool.map((p) => Math.exp(-Math.abs(p.rating + (p.potential - p.rating) * 0.3 - targetLevel) / spread));
    const p = rng.weighted(pool, weights);
    pool.splice(pool.indexOf(p), 1);
    picked.push(p);
    state.scouting.known[p.id] = { playerId: p.id, weeksWatched: 0, stars, foundWeek: state.week, foundSeason: state.season };
  }
  return picked;
}

/** Add or remove a player from the shortlist. Shortlisted players are watched every week, which narrows their band. */
export function toggleShortlist(state: GameState, playerId: number): boolean {
  const on = state.scouting.shortlist.includes(playerId);
  if (on) {
    state.scouting.shortlist = state.scouting.shortlist.filter((id) => id !== playerId);
    return false;
  }
  state.scouting.shortlist.push(playerId);
  state.scouting.known[playerId] ??= { playerId, weeksWatched: 0, stars: 0, foundWeek: state.week, foundSeason: state.season };
  return true;
}
