import { describe, expect, it } from 'vitest';
import { beginNextSeason, playWeek, playerGroup, startSeason } from '../engine';
import { NATIONS, NATION_IDS, promotedCount } from '../nations';
import { createWorld, PRESETS } from '../worldgen';
import type { NationId } from '../types';

function newGame(nation: NationId, seed = 42) {
  const state = createWorld({
    seed, slot: 1, nation, clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(state);
  return state;
}

describe('league rules', () => {
  for (const id of NATION_IDS) {
    it(`${id}: clubs relegated from each tier equal clubs promoted into it`, () => {
      const tiers = NATIONS[id].tiers;
      for (let t = 0; t < tiers.length - 1; t++) {
        expect(promotedCount(tiers[t + 1]), `${id} tier ${t + 1}`).toBe(tiers[t].down);
      }
    });
  }
});

describe('seasons', () => {
  for (const id of NATION_IDS) {
    it(`${id}: plays two full seasons and keeps every league the right size`, () => {
      const state = newGame(id);
      const sizes = state.groups.map((g) => g.clubIds.length);
      const clubCount = Object.keys(state.clubs).length;
      for (let s = 0; s < 2; s++) {
        while (state.phase === 'season') playWeek(state);
        expect(state.lastSeasonSummary).not.toBeNull();
        for (const g of state.groups) expect(g.fixtures.every((f) => f.played)).toBe(true);
        beginNextSeason(state);
        expect(state.groups.map((g) => g.clubIds.length)).toEqual(sizes);
        const all = state.groups.flatMap((g) => g.clubIds);
        expect(new Set(all).size).toBe(clubCount);
      }
      expect(playerGroup(state)).toBeDefined();
    });
  }
});

describe('match balance', () => {
  it('produces believable scorelines', () => {
    const state = newGame('ENG', 7);
    let goals = 0, games = 0, homeWins = 0, draws = 0;
    while (state.phase === 'season') {
      playWeek(state);
    }
    for (const g of state.groups) for (const f of g.fixtures) {
      games++;
      goals += (f.homeGoals ?? 0) + (f.awayGoals ?? 0);
      if (f.homeGoals! > f.awayGoals!) homeWins++;
      if (f.homeGoals === f.awayGoals) draws++;
    }
    const avg = goals / games;
    console.log({ avg, home: homeWins / games, draws: draws / games, summary: state.lastSeasonSummary });
    expect(avg).toBeGreaterThan(2.0);
    expect(avg).toBeLessThan(3.4);
    expect(homeWins / games).toBeGreaterThan(0.36);
    expect(homeWins / games).toBeLessThan(0.55);
    // Over seeds 1-8 the draw rate averages about 17.5% (16-19% per seed), so one seed needs some slack.
    expect(draws / games).toBeGreaterThan(0.15);
  });
});
