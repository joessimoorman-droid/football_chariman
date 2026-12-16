import { describe, expect, it } from 'vitest';
import data from '../nameData/onomaverse.json';
import { migrate, playWeek, startSeason } from '../engine';
import { eventsOf } from '../events';
import { isLegacyGeneratedName, migrateNames, NAMES_VERSION, planNameMigration } from '../nameMigration';
import { LEGACY_ROW_FIRST, LEGACY_ROW_LAST, NAME_POOLS } from '../names';
import { worldNames } from '../nameRegistry';
import { FREQUENCY_SMOOTHING, fullNameOf, generateName, NATION_COUNTRY, nameCountry, ROW_MIX } from '../personNames';
import { Rng } from '../rng';
import { createStaff } from '../staff';
import type { GameState, NationId, Player } from '../types';
import { createManager, createWorld, PRESETS } from '../worldgen';

const COUNTRIES = (data as { countries: Record<string, { m: string; f: string; s: string }> }).countries;
const NATIONS = Object.keys(NATION_COUNTRY) as NationId[];

function namesOf(country: string, kind: 'm' | 'f' | 's'): Map<string, number> {
  return new Map(COUNTRIES[country][kind].split('|').map((e) => [e.slice(0, e.lastIndexOf(':')), Number(e.slice(e.lastIndexOf(':') + 1))]));
}

function newGame(nation: NationId = 'ENG', seed = 7): GameState {
  const s = createWorld({
    seed, slot: 1, nation, clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Chair', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

const full = (p: Player) => `${p.firstName} ${p.lastName}`;

function clubDuplicates(s: GameState): string[] {
  const seen = new Map<string, Set<string>>();
  const dups: string[] = [];
  const all = [...Object.values(s.players), ...Object.values(s.continental?.foreignPlayers ?? {})];
  for (const p of all) {
    if (!p.clubId) continue;
    const key = String(p.clubId);
    const set = seen.get(key) ?? new Set();
    if (set.has(full(p))) dups.push(`${key}: ${full(p)}`);
    set.add(full(p));
    seen.set(key, set);
  }
  return dups;
}

function duplicateCount(players: Player[]): number {
  const names = players.map(full);
  return names.length - new Set(names).size;
}

/** What saves looked like before: every player named from the 30 x 30 hand-written pools. */
function legacyNames(s: GameState, seed = 99): GameState {
  const rng = new Rng(seed);
  const all = [...Object.values(s.players), ...Object.values(s.continental?.foreignPlayers ?? {})];
  for (const p of all) {
    const pool = NAME_POOLS[p.nationality as NationId];
    p.firstName = pool ? rng.pick(pool.first) : rng.pick(LEGACY_ROW_FIRST);
    p.lastName = pool ? rng.pick(pool.last) : rng.pick(LEGACY_ROW_LAST);
  }
  delete s.namesVersion;
  return s;
}

/** The save without player names, to check nothing else changes. */
function withoutNames(s: GameState): unknown {
  const copy = structuredClone(s);
  const strip = (list: Record<number, Player>) => {
    for (const p of Object.values(list)) {
      p.firstName = '';
      p.lastName = '';
    }
  };
  strip(copy.players);
  if (copy.continental) strip(copy.continental.foreignPlayers);
  delete copy.namesVersion;
  copy.lastPlayerMatch = null;
  copy.lastResults = [];
  if (copy.events) copy.events.pending = null;
  return copy;
}

const SMALL_LISTS = new Set(['POR', 'BEL', 'CZE', 'NOR', 'GRE', 'AUT', 'POL']);

describe('name generator', () => {
  it('draws first names and surnames from the nationality', () => {
    const rng = new Rng(1);
    for (const nation of NATIONS) {
      const cc = NATION_COUNTRY[nation];
      const firsts = namesOf(cc, 'm');
      const lasts = namesOf(cc, 's');
      for (let i = 0; i < 1500; i++) {
        const n = generateName(rng, nation);
        expect(firsts.has(n.first), `${nation} first ${n.first}`).toBe(true);
        // Spanish and Portuguese names can carry two surnames, each from the pool.
        const words = n.last.split(' ');
        const ok = lasts.has(n.last) || words.some((_, i) => i > 0 && lasts.has(words.slice(0, i).join(' ')) && lasts.has(words.slice(i).join(' ')));
        expect(ok, `${nation} surname ${n.last}`).toBe(true);
      }
    }
  });

  it('uses the gender asked for', () => {
    const rng = new Rng(2);
    for (const nation of NATIONS) {
      const female = namesOf(NATION_COUNTRY[nation], 'f');
      const male = namesOf(NATION_COUNTRY[nation], 'm');
      for (let i = 0; i < 300; i++) {
        expect(female.has(generateName(rng, nation, { gender: 'F' }).first)).toBe(true);
        expect(male.has(generateName(rng, nation, { gender: 'M' }).first)).toBe(true);
      }
    }
    // The classic mixed-gender trap: Andrea is a man's name in Italy, a woman's in Germany.
    expect(namesOf('IT', 'm').has('Andrea')).toBe(true);
    expect(namesOf('DE', 'm').has('Andrea')).toBe(false);
  });

  it('weights names by frequency ** 0.6', () => {
    const rng = new Rng(3);
    const pool = namesOf('GB', 'm');
    const weights = [...pool.values()].map((w) => w ** FREQUENCY_SMOOTHING);
    const total = weights.reduce((a, b) => a + b, 0);
    const [top] = [...pool.keys()];
    const expected = weights[0] / total;
    const n = 40_000;
    let hits = 0;
    for (let i = 0; i < n; i++) if (generateName(rng, 'ENG').first === top) hits++;
    expect(hits / n).toBeGreaterThan(expected * 0.85);
    expect(hits / n).toBeLessThan(expected * 1.15);
    // Smoothing gives the top name far less than its raw share.
    const raw = [...pool.values()][0] / [...pool.values()].reduce((a, b) => a + b, 0);
    expect(expected).toBeLessThan(raw);
  });

  it('gives a wide variety of names', () => {
    for (const nation of NATIONS) {
      const rng = new Rng(4);
      const names = Array.from({ length: 2000 }, () => generateName(rng, nation));
      const fulls = new Set(names.map(fullNameOf));
      // Portugal, Belgium and the nations added later have the smallest name lists; in a game, the uniqueness rules spread them further.
      expect(fulls.size, nation).toBeGreaterThan(SMALL_LISTS.has(nation) ? 1700 : 1900);
      expect(new Set(names.map((n) => n.first)).size, nation).toBeGreaterThan(80);
      expect(new Set(names.map((n) => n.last)).size, nation).toBeGreaterThan(120);
    }
  });

  it('follows local naming customs', () => {
    const rng = new Rng(5);
    const dutch = Array.from({ length: 3000 }, () => generateName(rng, 'NED').last);
    // Dutch particles are lower case after a first name: "Daan van Dijk", never "Van Dijk".
    expect(dutch.some((l) => l.startsWith('van ') || l.startsWith('de '))).toBe(true);
    expect(dutch.some((l) => /^(Van|De|Der|Den) /.test(l))).toBe(false);
    // Belgian (Flemish) particles stay capitalised.
    expect(Array.from({ length: 3000 }, () => generateName(rng, 'BEL').last).some((l) => /^(Van|De) /.test(l))).toBe(true);
    // Spanish double surnames and accents.
    const spanish = Array.from({ length: 3000 }, () => generateName(rng, 'ESP'));
    expect(spanish.some((n) => n.last.split(' ').length === 2)).toBe(true);
    expect(spanish.some((n) => n.last.includes('García') || n.last.includes('Fernández'))).toBe(true);
    expect(spanish.some((n) => /\b(Garcia|Fernandez|Jose)\b/.test(fullNameOf(n)))).toBe(false);
    // Italian apostrophes.
    expect(namesOf('IT', 's').has("D'Angelo")).toBe(true);
  });

  it('falls back for nationalities without data', () => {
    const rng = new Rng(6);
    expect(nameCountry('ENG')).toBe('GB');
    expect(nameCountry('SCO')).toBe('GB');
    expect(nameCountry('LU')).toBe('BE');
    expect(nameCountry('XX')).toBe('RoW');
    expect(nameCountry('RoW')).toBe('RoW');
    const rowCountries = Object.keys(ROW_MIX);
    const rowFirsts = new Set(rowCountries.flatMap((c) => [...namesOf(c, 'm').keys()]));
    for (let i = 0; i < 500; i++) {
      for (const nat of ['RoW', 'XX', 'JP']) {
        const n = generateName(rng, nat);
        expect(n.first.length).toBeGreaterThan(0);
        expect(n.last.length).toBeGreaterThan(0);
        expect(rowFirsts.has(n.first)).toBe(true);
      }
    }
  });

  it('never repeats a name within a club and avoids the rest of the game', () => {
    const rng = new Rng(8);
    const club = new Set<string>();
    const world = new Set<string>();
    // Even a tiny pool cannot repeat inside the club.
    for (let i = 0; i < 40; i++) {
      const n = fullNameOf(generateName(rng, 'POR', { taken: { club, world } }));
      expect(club.has(n)).toBe(false);
      club.add(n);
    }
    expect(world.size).toBe(40);
  });

  it('is fast', () => {
    const rng = new Rng(9);
    const world = new Set<string>();
    const t = performance.now();
    for (let i = 0; i < 50_000; i++) generateName(rng, NATIONS[i % NATIONS.length], { taken: { world } });
    expect(performance.now() - t).toBeLessThan(2000);
  });
});

describe('names in a new game', () => {
  it('has no club duplicates and very few league-wide ones', () => {
    for (const nation of NATIONS) {
      const s = newGame(nation, 11);
      expect(s.namesVersion).toBe(NAMES_VERSION);
      expect(clubDuplicates(s)).toEqual([]);
      const players = Object.values(s.players);
      expect(duplicateCount(players), nation).toBeLessThanOrEqual(Math.ceil(players.length * 0.002));
      // Players are mostly from the nation, and their names match their nationality.
      const home = players.filter((p) => p.nationality === nation);
      const firsts = namesOf(NATION_COUNTRY[nation], 'm');
      expect(home.filter((p) => firsts.has(p.firstName)).length).toBe(home.length);
    }
  });

  it('keeps managers and staff apart from the players', () => {
    const s = newGame('GER', 12);
    const playerNames = new Set(Object.values(s.players).map(full));
    const managerNames = Object.values(s.managers).map((m) => m.name);
    expect(managerNames.filter((n) => playerNames.has(n)).length).toBeLessThanOrEqual(1);
    expect(new Set(managerNames).size).toBeGreaterThanOrEqual(managerNames.length - 1);
    // The generator is shared: managers and staff get names from their nation too.
    const rng = new Rng(1);
    const m = createManager(rng, 1, 'ITA', 50, worldNames(s));
    expect(namesOf('IT', 'm').has(m.name.split(' ')[0])).toBe(true);
    const st = createStaff(rng, 2, 'Scout', 3, 'FRA', worldNames(s));
    expect(st.name.split(' ').length).toBeGreaterThanOrEqual(2);
  });

  it('keeps clubs free of duplicates over a season', () => {
    const s = newGame('ENG', 13);
    for (let i = 0; i < 20; i++) playWeek(s);
    expect(clubDuplicates(s)).toEqual([]);
  });
});

describe('migrating old saves', () => {
  it('renames duplicates once and changes nothing else', () => {
    const s = legacyNames(newGame('ENG', 21));
    const before = structuredClone(s);
    const all = Object.values(s.players);
    expect(duplicateCount(all)).toBeGreaterThan(100);
    expect(clubDuplicates(s).length).toBeGreaterThan(0);

    const t = performance.now();
    const result = migrateNames(s);
    const ms = performance.now() - t;
    expect(result.ran).toBe(true);
    expect(result.renamed).toBe(duplicateCount(Object.values(before.players)));
    expect(ms).toBeLessThan(1500);
    expect(s.namesVersion).toBe(NAMES_VERSION);

    // No duplicates left, in clubs or across the league.
    expect(clubDuplicates(s)).toEqual([]);
    expect(duplicateCount(Object.values(s.players))).toBe(0);

    // One original of each duplicate name is kept, and unique names are untouched.
    const beforeNames = new Map<string, number>();
    for (const p of Object.values(before.players)) beforeNames.set(full(p), (beforeNames.get(full(p)) ?? 0) + 1);
    const afterNames = new Set(Object.values(s.players).map(full));
    for (const [name] of beforeNames) expect(afterNames.has(name), name).toBe(true);
    for (const p of Object.values(before.players)) if (beforeNames.get(full(p)) === 1) expect(full(s.players[p.id])).toBe(full(p));

    // Ids, attributes, contracts, statistics and everything else stay the same.
    expect(Object.keys(s.players)).toEqual(Object.keys(before.players));
    expect(withoutNames(s)).toEqual(withoutNames(before));
    // Renamed players get names that fit their nationality.
    for (const p of Object.values(s.players)) {
      if (full(p) === full(before.players[p.id]) || p.nationality === 'RoW') continue;
      expect(namesOf(NATION_COUNTRY[p.nationality as NationId], 'm').has(p.firstName)).toBe(true);
    }
  });

  it('keeps the name of your own player when someone elsewhere shares it', () => {
    const s = legacyNames(newGame('ENG', 22));
    const mine = Object.values(s.players).find((p) => p.clubId === s.playerClubId)!;
    const other = Object.values(s.players).find((p) => p.clubId !== s.playerClubId && p.clubId && p.id < mine.id) ?? Object.values(s.players).find((p) => p.clubId !== s.playerClubId)!;
    other.firstName = mine.firstName;
    other.lastName = mine.lastName;
    const name = full(mine);
    migrateNames(s);
    expect(full(mine)).toBe(name);
    expect(full(other)).not.toBe(name);
  });

  it('is idempotent and the same on every device', () => {
    const a = legacyNames(newGame('ITA', 23));
    const b = structuredClone(a);
    migrateNames(a);
    migrateNames(b);
    expect(a).toEqual(b);
    const once = structuredClone(a);
    expect(migrateNames(a)).toEqual({ ran: false, renamed: 0 });
    expect(a).toEqual(once);
    // Even if the version mark were lost, a second run finds nothing to rename.
    delete a.namesVersion;
    expect(migrateNames(a).renamed).toBe(0);
  });

  it('leaves names that the old pools did not generate alone', () => {
    const s = legacyNames(newGame('FRA', 24));
    const players = Object.values(s.players).slice(0, 3);
    for (const p of players) {
      p.firstName = 'Zinédine';
      p.lastName = 'Custom';
    }
    expect(isLegacyGeneratedName('Zinédine', 'Custom')).toBe(false);
    migrateNames(s);
    for (const p of players) expect(full(p)).toBe('Zinédine Custom');
  });

  it('works out the renames without touching the save', () => {
    const s = legacyNames(newGame('NED', 25));
    const before = structuredClone(s);
    const plan = planNameMigration(s);
    expect(plan.size).toBeGreaterThan(0);
    expect(s).toEqual(before);
  });

  it('updates an open club event about a renamed player', () => {
    const s = legacyNames(newGame('ENG', 26));
    const groups = new Map<string, Player[]>();
    for (const p of Object.values(s.players)) groups.set(full(p), [...(groups.get(full(p)) ?? []), p]);
    // A duplicate at another club: the one that will be renamed.
    const dup = [...groups.values()].find((g) => g.length > 1 && g.every((p) => p.clubId !== s.playerClubId))!;
    const plan = planNameMigration(s);
    const renamed = dup.find((p) => plan.has(p.id))!;
    eventsOf(s).pending = {
      id: 1, key: 'test', season: s.season, week: s.week,
      title: `${full(renamed)}'s agent wants a raise`,
      body: `${renamed.lastName} wants more money.`,
      choices: [{ label: 'Pay', hint: `${renamed.lastName} is happy` }],
      data: { playerId: renamed.id },
    };
    const oldLast = renamed.lastName;
    migrateNames(s);
    expect(s.events!.pending!.title).toBe(`${full(renamed)}'s agent wants a raise`);
    expect(s.events!.pending!.body).toBe(`${renamed.lastName} wants more money.`);
    if (renamed.lastName !== oldLast) expect(s.events!.pending!.choices[0].hint).not.toContain(oldLast);
  });

  it('runs from the normal load path, and the game plays on', () => {
    const s = legacyNames(newGame('POR', 27));
    const loaded = migrate(JSON.parse(JSON.stringify(s)) as GameState);
    expect(loaded.namesVersion).toBe(NAMES_VERSION);
    expect(clubDuplicates(loaded)).toEqual([]);
    for (let i = 0; i < 4; i++) playWeek(loaded);
    expect(clubDuplicates(loaded)).toEqual([]);
    // Still plain JSON for the save.
    expect(JSON.parse(JSON.stringify(loaded))).toEqual(loaded);
  });
});
