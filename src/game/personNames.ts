// Names for fictional people: players, managers, staff and anyone else.
//
// First names and surnames come from the Onomaverse name datasets, bundled as
// a compact local file (src/game/nameData/onomaverse.json, built by
// scripts/build-name-data.mjs). Nothing is fetched at runtime.
//
//   Names data from Onomaverse (https://onomaverse.com/datasets), licensed CC BY 4.0.
//
// Names are drawn by nationality and gender, weighted by how common they are,
// with the frequency smoothed (frequency ** 0.6) so the most common names do not
// crowd out the rest. Nationalities without data fall back to a related pool,
// then to a Rest of World mix, then to the original hand-written pools.

import data from './nameData/onomaverse.json';
import { LEGACY_ROW_FIRST, LEGACY_ROW_LAST, NAME_POOLS } from './names';
import type { Rng } from './rng';
import type { NationId } from './types';

export type Gender = 'M' | 'F';

export interface PersonName {
  first: string;
  last: string;
}

/** Names already in use. A name is never repeated within `club`; `world` is avoided where possible. */
export interface NameTaken {
  /** Full names at the same club: always avoided. */
  club?: ReadonlySet<string>;
  /** Full names anywhere in the game: avoided unless that takes too many tries. New names are added to it. */
  world?: Set<string>;
}

export interface NameOptions {
  gender?: Gender;
  taken?: NameTaken;
}

/** Weight = frequency ** FREQUENCY_SMOOTHING. Below 1 flattens the curve for more variety. */
export const FREQUENCY_SMOOTHING = 0.6;

/** Tries to find a name nobody else has before accepting a league-wide repeat. */
const WORLD_TRIES = 24;
/** Tries to find a name nobody at the club has. */
const CLUB_TRIES = 200;

/** The game's nations and the country whose names they use. */
export const NATION_COUNTRY: Record<NationId, string> = {
  ENG: 'GB',
  ESP: 'ES',
  GER: 'DE',
  ITA: 'IT',
  FRA: 'FR',
  NED: 'NL',
  POR: 'PT',
  BEL: 'BE',
  CZE: 'CZ',
  TUR: 'TR',
  NOR: 'NO',
  GRE: 'GR',
  AUT: 'AT',
  SCO: 'GB',
  POL: 'PL',
};

/**
 * Where "Rest of World" players and staff come from, roughly in line with
 * where European clubs find players. Each person's names come from one country.
 */
export const ROW_MIX: Record<string, number> = {
  BR: 12, AR: 7, UY: 3, CO: 4, MX: 2, CL: 2, PE: 1, US: 3, CA: 1, IE: 3, CH: 3, DK: 3, SE: 3, FI: 1,
  HR: 3, AL: 1, RU: 2, NG: 7, GH: 5, CM: 4, ZA: 2, MA: 4, DZ: 3, TN: 2, EG: 2,
};

/** Countries without their own data use a related pool. */
const ALIASES: Record<string, string> = {
  UK: 'GB', SCO: 'GB', WAL: 'GB', NIR: 'GB', LU: 'BE', MC: 'FR', AD: 'ES', SM: 'IT', VA: 'IT', MT: 'IT', LI: 'CH',
  SI: 'HR', BA: 'HR', ME: 'HR', RS: 'HR', MK: 'HR', SK: 'CZ', IS: 'NO', EE: 'FI', BY: 'RU', UA: 'RU', KZ: 'RU', MD: 'RU',
  BO: 'PE', EC: 'PE', PY: 'UY', VE: 'CO', CR: 'MX', PA: 'CO', GT: 'MX', HN: 'MX', SV: 'MX', NI: 'MX', DO: 'CO', CU: 'MX',
  AO: 'PT', MZ: 'PT', CV: 'PT', GW: 'PT', SN: 'CM', CI: 'CM', ML: 'CM', GN: 'CM', BF: 'CM', TG: 'GH', BJ: 'CM', GA: 'CM', CD: 'CM',
  LY: 'TN', AU: 'GB', NZ: 'GB', CY: 'GR', BG: 'GR', LT: 'PL', LV: 'PL', GE: 'TR', AZ: 'TR', AM: 'TR',
};

/** Naming customs that the frequency lists cannot show on their own. */
const DOUBLE_SURNAME: Record<string, number> = {
  // Spanish speakers carry both parents' surnames; footballers often use both.
  ES: 0.15, AR: 0.08, UY: 0.08, CO: 0.12, MX: 0.12, CL: 0.12, PE: 0.12,
  // Portuguese and Brazilian names often show two family names.
  PT: 0.2, BR: 0.12,
};

interface Pool {
  names: string[];
  cum: Float64Array;
  total: number;
}

interface CountryData {
  m: string;
  f: string;
  s: string;
}

const COUNTRIES = (data as { countries: Record<string, CountryData> }).countries;
const pools = new Map<string, Pool | null>();

function buildPool(encoded: string): Pool | null {
  if (!encoded) return null;
  const names: string[] = [];
  const weights: number[] = [];
  for (const entry of encoded.split('|')) {
    const i = entry.lastIndexOf(':');
    const w = Number(entry.slice(i + 1));
    if (i <= 0 || !(w > 0)) continue;
    names.push(entry.slice(0, i));
    weights.push(Math.pow(w, FREQUENCY_SMOOTHING));
  }
  if (!names.length) return null;
  const cum = new Float64Array(names.length);
  let total = 0;
  weights.forEach((w, i) => (cum[i] = total += w));
  return { names, cum, total };
}

function poolFor(country: string, kind: 'm' | 'f' | 's'): Pool | null {
  const key = `${country}:${kind}`;
  if (!pools.has(key)) pools.set(key, COUNTRIES[country] ? buildPool(COUNTRIES[country][kind]) : null);
  return pools.get(key)!;
}

function draw(rng: Rng, pool: Pool): string {
  const r = rng.next() * pool.total;
  let lo = 0;
  let hi = pool.cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pool.cum[mid] > r) hi = mid;
    else lo = mid + 1;
  }
  return pool.names[lo];
}

/** The data country for a nationality: a game nation, an ISO code, 'RoW' or anything else. */
export function nameCountry(nationality: string): string | 'RoW' {
  const code = nationality.toUpperCase();
  const direct = NATION_COUNTRY[code as NationId] ?? code;
  if (COUNTRIES[direct]) return direct;
  const alias = ALIASES[direct];
  if (alias && COUNTRIES[alias]) return alias;
  return 'RoW';
}

/** True when a nationality has its own name data (not a fallback). */
export function hasNameData(nationality: string): boolean {
  const c = nameCountry(nationality);
  return c !== 'RoW' && (NATION_COUNTRY[nationality as NationId] ?? nationality.toUpperCase()) === c;
}

const rowCountries = Object.keys(ROW_MIX).filter((c) => COUNTRIES[c]);
const rowWeights = rowCountries.map((c) => ROW_MIX[c]);

function pickCountry(rng: Rng, nationality: string): string | null {
  const c = nameCountry(nationality);
  if (c !== 'RoW') return c;
  return rowCountries.length ? rng.weighted(rowCountries, rowWeights) : null;
}

/** One name with no uniqueness rules. */
function drawName(rng: Rng, nationality: string, gender: Gender): PersonName {
  const country = pickCountry(rng, nationality);
  const firsts = country ? poolFor(country, gender === 'F' ? 'f' : 'm') : null;
  const lasts = country ? poolFor(country, 's') : null;
  if (!country || !firsts || !lasts) return legacyName(rng, nationality);
  const first = draw(rng, firsts);
  let last = draw(rng, lasts);
  const double = DOUBLE_SURNAME[country] ?? 0;
  if (double && rng.chance(double)) {
    const second = draw(rng, lasts);
    if (second !== last) last = `${last} ${second}`;
  }
  return { first, last };
}

/** The original hand-written pools, kept as the last fallback. */
function legacyName(rng: Rng, nationality: string): PersonName {
  const pool = NAME_POOLS[nationality as NationId];
  if (!pool) return { first: rng.pick(LEGACY_ROW_FIRST), last: rng.pick(LEGACY_ROW_LAST) };
  return { first: rng.pick(pool.first), last: rng.pick(pool.last) };
}

export function fullNameOf(n: PersonName): string {
  return `${n.first} ${n.last}`;
}

/**
 * A name for a new person of the given nationality (a game nation such as
 * 'ITA', an ISO country code such as 'BR', or 'RoW'). Never repeats a name in
 * `taken.club`, and avoids `taken.world` unless the pool is nearly used up.
 */
export function generateName(rng: Rng, nationality: string, opts: NameOptions = {}): PersonName {
  const gender = opts.gender ?? 'M';
  const club = opts.taken?.club;
  const world = opts.taken?.world;
  let name = drawName(rng, nationality, gender);
  for (let i = 0; i < CLUB_TRIES; i++) {
    const full = fullNameOf(name);
    if (!club?.has(full) && !(i < WORLD_TRIES && world?.has(full))) break;
    name = drawName(rng, nationality, gender);
  }
  world?.add(fullNameOf(name));
  return name;
}
