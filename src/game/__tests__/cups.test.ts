import { describe, expect, it } from 'vitest';
import { beginNextSeason, finishOffseason, migrate, offseasonMatchNow, playMidweek, playOffseasonWeek, playWeek, startSeason } from '../engine';
import { continentalStepWeek, offseasonOver, offWeek } from '../offseason';
import { CONTINENTAL_STEPS, continentalMatchNow, continentalPlaces, continentalRunning, cupMatchThisWeek, playContinentalStep } from '../cups';
import { NATIONS, NATION_IDS } from '../nations';
import { windowOpen } from '../transfers';
import { createWorld, PRESETS } from '../worldgen';
import type { GameState, NationId } from '../types';

function world(nation: NationId, seed: number): GameState {
  return createWorld({
    seed, slot: 1, nation, clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
}

function newGame(nation: NationId, seed = 42): GameState {
  const state = world(nation, seed);
  startSeason(state);
  return state;
}

function playSeason(state: GameState, midweek = false): void {
  while (state.phase === 'season') {
    if (midweek && cupMatchThisWeek(state)) playMidweek(state);
    playWeek(state);
  }
}

const tierOf = (state: GameState, id: number) => state.groups.find((g) => g.clubIds.includes(id))!.tier;
const tierClubs = (state: GameState, tier: number) => state.groups.filter((g) => g.tier === tier).flatMap((g) => g.clubIds);

describe('domestic cup', () => {
  for (const id of NATION_IDS) {
    it(`${id}: tier 5 starts, each round adds the next tier up, one winner`, () => {
      const state = newGame(id);
      const cup = state.cup!;
      expect(cup.tiered).toBe(true);
      const tier5 = tierClubs(state, 5);
      const first = cup.rounds[0];
      const inFirst = [...first.byes, ...first.ties.flatMap((t) => [t.home, t.away])];
      expect([...inFirst].sort()).toEqual([...tier5].sort());
      expect(first.byes.length).toBe(tier5.length % 2);
      const weeks = cup.schedule.map((w) => w[0]);
      expect(new Set(weeks).size).toBe(weeks.length);
      expect(weeks.at(-1)!).toBeLessThan(state.seasonWeeks);

      playSeason(state, true);
      const done = state.cup!;
      expect(done.winner).toBeDefined();
      expect(done.rounds.length).toBe(done.roundNames.length);
      expect(done.rounds.at(-1)!.name).toBe('Final');
      expect(done.rounds.at(-1)!.ties).toHaveLength(1);
      // Round r (0-based, r < 5) brings in tier 5 - r: the newcomers are exactly that tier's clubs.
      for (let r = 1; r < 5; r++) {
        const prev = done.rounds[r - 1];
        const through = new Set([...prev.byes, ...prev.ties.map((t) => t.winner!)]);
        const inRound = [...done.rounds[r].byes, ...done.rounds[r].ties.flatMap((t) => [t.home, t.away])];
        const newcomers = inRound.filter((c) => !through.has(c));
        expect(newcomers.length, `${id} round ${r + 1}`).toBe(tierClubs(state, 5 - r).length);
        expect(newcomers.every((c) => tierOf(state, c) === 5 - r)).toBe(true);
        expect(done.rounds[r].byes.length).toBe(inRound.length % 2);
      }
      for (const r of done.rounds) expect(r.ties.every((t) => t.winner !== undefined)).toBe(true);
      expect(state.lastSeasonSummary?.cupNotes?.length).toBeGreaterThan(0);
    });
  }
});

describe('Continental Champions Cup', () => {
  it('places by nation rank: the qualifying round fills exactly the group places the direct entrants leave', () => {
    const places = continentalPlaces();
    const direct = NATION_IDS.reduce((a, n) => a + places[n].direct, 0);
    const qualifying = NATION_IDS.reduce((a, n) => a + places[n].qualifying, 0);
    expect(direct + qualifying / 2).toBe(32);
    for (const n of NATION_IDS) expect(places[n].direct).toBeGreaterThanOrEqual(1);
    // A higher rank never gets fewer places.
    const byRank = [...NATION_IDS].sort((a, b) => NATIONS[a].rank - NATIONS[b].rank);
    for (let i = 1; i < byRank.length; i++) {
      const [hi, lo] = [places[byRank[i - 1]], places[byRank[i]]];
      expect(hi.direct + hi.qualifying).toBeGreaterThanOrEqual(lo.direct + lo.qualifying);
    }
  });

  it('follows the season: places by rank, a seeded qualifying round, groups and knockouts to a winner', () => {
    const state = newGame('ENG', 3);
    expect(state.continental ?? null).toBeNull();
    playSeason(state);
    const cc = state.continental!;
    // Drawn at the end of the league, then played week by week through the off-season.
    expect(cc.step).toBe(0);
    while (!offseasonOver(state)) {
      playOffseasonWeek(state);
      expect(cc.step === CONTINENTAL_STEPS || continentalStepWeek(cc.step) >= offWeek(state)).toBe(true);
    }
    expect(cc.step).toBe(CONTINENTAL_STEPS);
    expect(cc.winner).toBeDefined();
    const places = continentalPlaces();
    const total = NATION_IDS.reduce((a, n) => a + places[n].direct + places[n].qualifying, 0);
    expect(Object.keys(cc.nationOf)).toHaveLength(total);
    for (const n of NATION_IDS) {
      const ids = Object.keys(cc.nationOf).map(Number).filter((c) => cc.nationOf[c] === n);
      expect(ids.map((c) => cc.finish[c]).sort((a, b) => a - b)).toEqual(Array.from({ length: places[n].direct + places[n].qualifying }, (_, i) => i + 1));
    }
    const home = Object.keys(cc.nationOf).map(Number).filter((c) => cc.nationOf[c] === 'ENG');
    for (const c of home) expect(tierOf(state, c)).toBe(1);

    const qualifying = cc.knockout[0];
    const direct = NATION_IDS.reduce((a, n) => a + places[n].direct, 0);
    expect(qualifying.ties).toHaveLength(32 - direct);
    for (const t of qualifying.ties) {
      for (const c of [t.home, t.away]) expect(cc.finish[c]).toBeGreaterThan(places[cc.nationOf[c] as NationId].direct);
      expect(cc.nationOf[t.home]).not.toBe(cc.nationOf[t.away]);
    }
    expect(cc.groups).toHaveLength(8);
    const inGroups = cc.groups.flatMap((g) => g.clubIds);
    expect(new Set(inGroups).size).toBe(32);
    for (const [c, f] of Object.entries(cc.finish)) if (f <= places[cc.nationOf[Number(c)] as NationId].direct) expect(inGroups).toContain(Number(c));
    for (const g of cc.groups) expect(new Set(g.clubIds.map((c) => cc.nationOf[c])).size).toBe(4);
    expect(cc.knockout.map((r) => r.ties.length)).toEqual([32 - direct, 8, 4, 2, 1]);
    // Foreign clubs never join the leagues.
    for (const id of Object.keys(cc.foreignClubs)) expect(state.clubs[Number(id)]).toBeUndefined();
    beginNextSeason(state);
    expect(state.phase).toBe('season');
    expect(state.cup!.season).toBe(state.season);
  });

  it('the player plays each match after the season with squads frozen, and winning it is the victory', () => {
    // Put the player club in the top tier with a team far better than anyone else.
    // Ties can still go to penalties and even this team wins only about one run in three, so allow plenty of attempts.
    let won: GameState | null = null;
    for (let seed = 5; seed < 30 && !won; seed++) {
      const state = world('NED', seed);
      const top = state.groups.find((g) => g.tier === 1)!;
      const own = state.groups.find((g) => g.clubIds.includes(state.playerClubId))!;
      const swap = top.clubIds[0];
      top.clubIds[0] = state.playerClubId;
      own.clubIds[own.clubIds.indexOf(state.playerClubId)] = swap;
      for (const p of Object.values(state.players)) if (p.clubId === state.playerClubId) p.rating = 99;
      state.clubs[state.playerClubId].reputation = 100;
      startSeason(state);
      playSeason(state, true);
      expect(state.continental!.nationOf[state.playerClubId]).toBe('NED');
      expect(state.victory ?? null).toBeNull();
      let matches = 0;
      while (continentalRunning(state)) {
        expect(windowOpen(state)).toBe(false);
        // Direct qualifiers have no match in the qualifying weeks; those weeks just pass.
        if (!continentalMatchNow(state)) {
          expect(offWeek(state)).toBeLessThan(2);
          playOffseasonWeek(state);
          continue;
        }
        expect(offseasonMatchNow(state)?.competition).toBe('continental');
        const r = playContinentalStep(state);
        expect([r.playerMatch!.home, r.playerMatch!.away]).toContain(state.playerClubId);
        matches++;
      }
      // Once the run is over the window opens and the rest of the cup plays out as the weeks pass.
      expect(windowOpen(state)).toBe(true);
      finishOffseason(state);
      // A two-legged qualifier can be lost on the day; that seed then just doesn't count.
      expect(matches).toBeGreaterThanOrEqual(2);
      if (state.continental!.winner === state.playerClubId) {
        expect(matches).toBeGreaterThanOrEqual(6);
        won = state;
      }
    }
    expect(won).not.toBeNull();
    expect(won!.victory).toMatchObject({ season: won!.continental!.season, seen: false });
    expect(won!.trophies.some((t) => t.startsWith('Continental Champions Cup winners'))).toBe(true);
  });
});

describe('older saves', () => {
  it('a save from before the cups loads mid-season and gets a cup for the rest of it', () => {
    const state = newGame('GER', 11);
    for (let i = 0; i < 6; i++) playWeek(state);
    delete state.cup;
    delete state.continental;
    delete state.victory;
    const old = JSON.parse(JSON.stringify(state)) as GameState;
    migrate(old);
    expect(old.cup).toBeTruthy();
    expect(old.cup!.schedule.every(([w]) => w > 6)).toBe(true);
    playSeason(old, true);
    finishOffseason(old);
    expect(old.cup!.winner).toBeDefined();
    expect(old.continental!.winner).toBeDefined();
  });

  it('a save with the first in-season continental cup drops it and carries on', () => {
    const state = newGame('BEL', 12);
    for (let i = 0; i < 4; i++) playWeek(state);
    // The first cups stored the continental cup by weeks, with no matchday counter.
    (state as unknown as { continental: object }).continental = {
      name: 'Continental Champions Cup', season: state.season, groups: [], groupWeeks: [5], koSchedule: [],
      knockout: [], foreignClubs: {}, foreignManagers: {}, foreignPlayers: {}, nationOf: {},
    };
    migrate(state);
    expect(state.continental).toBeNull();
    playSeason(state, true);
    finishOffseason(state);
    expect(state.continental!.step).toBe(CONTINENTAL_STEPS);
    beginNextSeason(state);
    expect(state.cup!.season).toBe(state.season);
  });
});
