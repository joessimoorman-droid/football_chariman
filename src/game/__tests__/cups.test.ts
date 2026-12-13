import { describe, expect, it } from 'vitest';
import { beginNextSeason, migrate, playMidweek, playWeek, startSeason } from '../engine';
import { cupMatchThisWeek, cupMatchesFor } from '../cups';
import { NATION_IDS } from '../nations';
import { createWorld, PRESETS } from '../worldgen';
import type { GameState, NationId } from '../types';

function newGame(nation: NationId, seed = 42): GameState {
  const state = createWorld({
    seed, slot: 1, nation, clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(state);
  return state;
}

function playSeason(state: GameState, midweek = false): void {
  while (state.phase === 'season') {
    if (midweek && cupMatchThisWeek(state)) playMidweek(state);
    playWeek(state);
  }
}

describe('domestic cup', () => {
  for (const id of NATION_IDS) {
    it(`${id}: every club enters, every round is played and there is one winner`, () => {
      const state = newGame(id);
      const cup = state.cup!;
      expect(cup).toBeTruthy();
      const clubCount = Object.keys(state.clubs).length;
      expect(cup.entrants.length).toBe(clubCount);
      const first = cup.rounds[0];
      const inFirst = [...first.byes, ...first.ties.flatMap((t) => [t.home, t.away])];
      expect(new Set(inFirst).size).toBe(clubCount);
      // Rounds are on separate weeks, inside the league season, and never on a continental week.
      const weeks = cup.schedule.map((w) => w[0]);
      expect([...weeks].sort((a, b) => a - b)).toEqual(weeks);
      const continentalWeeks = new Set([...state.continental!.groupWeeks, ...state.continental!.koSchedule.flat()]);
      for (const w of weeks) expect(continentalWeeks.has(w)).toBe(false);
      expect(weeks.at(-1)!).toBeLessThan(state.seasonWeeks);

      playSeason(state, true);
      const done = state.cup!;
      expect(done.rounds.length).toBe(done.roundNames.length);
      expect(done.winner).toBeDefined();
      expect(done.rounds.at(-1)!.ties).toHaveLength(1);
      expect(done.rounds.every((r) => r.ties.every((t) => t.winner !== undefined))).toBe(true);
      expect(state.lastSeasonSummary?.cupNotes?.length).toBeGreaterThan(0);
    });
  }
});

describe('Continental Champions Cup', () => {
  it('runs groups and knockouts to a winner, and top-tier finishers qualify next season', () => {
    const state = newGame('ENG', 3);
    const cc = state.continental!;
    expect(cc.groups).toHaveLength(8);
    for (const g of cc.groups) {
      expect(g.clubIds).toHaveLength(4);
      // Never two clubs from one nation in a group.
      expect(new Set(g.clubIds.map((c) => cc.nationOf[c])).size).toBe(4);
    }
    // Foreign clubs stay out of the national leagues.
    for (const id of Object.keys(cc.foreignClubs)) expect(state.clubs[Number(id)]).toBeUndefined();
    playSeason(state);
    const done = state.continental!;
    expect(done.groups.every((g) => g.fixtures.every((f) => f.played))).toBe(true);
    expect(done.knockout.map((r) => r.ties.length)).toEqual([8, 4, 2, 1]);
    expect(done.winner).toBeDefined();

    const top = state.groups.find((g) => g.tier === 1)!;
    const finish = top.clubIds.map((c) => ({ c, h: state.clubs[c].history.at(-1)! })).sort((a, b) => a.h.position - b.h.position);
    beginNextSeason(state);
    const next = state.continental!;
    const home = Object.entries(next.nationOf).filter(([, n]) => n === 'ENG').map(([c]) => Number(c));
    // The top 4 qualify, unless one of them was relegated (not possible) or swapped places.
    expect(home.sort()).toEqual(finish.slice(0, 4).map((x) => x.c).sort());
  });

  it('winning it is the victory', () => {
    // Put the player club in the top tier with a team far better than anyone else.
    // Cup ties can still go to penalties, so allow a few attempts.
    let won: GameState | null = null;
    for (let seed = 5; seed < 10 && !won; seed++) {
      const state = createWorld({
        seed, slot: 1, nation: 'NED', clubName: 'Test Town FC', town: 'Test Town',
        kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
        chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
      });
      const top = state.groups.find((g) => g.tier === 1)!;
      const own = state.groups.find((g) => g.clubIds.includes(state.playerClubId))!;
      const swap = top.clubIds[0];
      top.clubIds[0] = state.playerClubId;
      own.clubIds[own.clubIds.indexOf(state.playerClubId)] = swap;
      for (const p of Object.values(state.players)) if (p.clubId === state.playerClubId) p.rating = 99;
      state.clubs[state.playerClubId].reputation = 100;
      startSeason(state);
      expect(state.continental!.nationOf[state.playerClubId]).toBe('NED');
      expect(cupMatchesFor(state).some((m) => m.competition === 'continental')).toBe(true);
      expect(state.victory ?? null).toBeNull();
      playSeason(state, true);
      if (state.continental!.winner === state.playerClubId) won = state;
    }
    expect(won).not.toBeNull();
    expect(won!.victory).toMatchObject({ seen: false });
    expect(won!.trophies.some((t) => t.startsWith('Continental Champions Cup winners'))).toBe(true);
  });
});

describe('older saves', () => {
  it('a save from before the cups loads mid-season and gets a cup for the rest of it', () => {
    const state = newGame('GER', 11);
    for (let i = 0; i < 8; i++) playWeek(state);
    delete state.cup;
    delete state.continental;
    delete state.victory;
    const old = JSON.parse(JSON.stringify(state)) as GameState;
    migrate(old);
    expect(old.cup).toBeTruthy();
    expect(old.cup!.schedule.every(([w]) => w > 8)).toBe(true);
    playSeason(old, true);
    expect(old.cup!.winner).toBeDefined();
    beginNextSeason(old);
    expect(old.continental).toBeTruthy();
  });

  it('a save from before the cups at season end starts them next season', () => {
    const state = newGame('BEL', 12);
    playSeason(state);
    delete state.cup;
    delete state.continental;
    migrate(state);
    expect(state.cup).toBeNull();
    beginNextSeason(state);
    expect(state.cup).toBeTruthy();
    expect(state.continental).toBeTruthy();
  });
});
