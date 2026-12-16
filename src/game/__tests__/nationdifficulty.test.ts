import { describe, expect, it } from 'vitest';
import { NATION_DIFFICULTY, TIER_QUALITY } from '../config';
import { NATIONS, NATION_IDS, nationStars } from '../nations';
import { createWorld, PRESETS } from '../worldgen';
import type { GameState, NationId, Player } from '../types';

function world(nation: NationId, seed: number): GameState {
  return createWorld({
    seed, slot: 1, nation, clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
}

function squadMeans(state: GameState): Map<number, number> {
  const by = new Map<number, Player[]>();
  for (const p of Object.values(state.players)) by.set(p.clubId, [...(by.get(p.clubId) ?? []), p]);
  return new Map([...by].map(([id, squad]) => [id, squad.reduce((a, p) => a + p.rating, 0) / squad.length]));
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** The player's first squad against the level of the fifth tier, averaged over a dozen worlds. */
function startGap(nation: NationId): number {
  return mean(
    SEEDS.map((seed) => {
      const state = world(nation, seed);
      const own = Object.values(state.clubs).find((c) => c.isPlayer)!;
      return squadMeans(state).get(own.id)! - (TIER_QUALITY[5] + NATIONS[nation].strength);
    }),
  );
}

/** How far the computer's clubs of one tier lie apart, averaged over the tiers and a few worlds. */
function tierSpread(nation: NationId): number {
  return mean(
    SEEDS.slice(0, 5).flatMap((seed) => {
      const state = world(nation, seed);
      const means = squadMeans(state);
      return [1, 2, 3, 4, 5].map((tier) =>
        sd(state.groups.filter((g) => g.tier === tier).flatMap((g) => g.clubIds).filter((id) => !state.clubs[id].isPlayer).map((id) => means.get(id)!)),
      );
    }),
  );
}

describe('nation difficulty', () => {
  it('gives every nation one to five stars by its rank', () => {
    expect(nationStars('ENG')).toBe(5);
    expect(nationStars('ITA')).toBe(4);
    expect(nationStars('GER')).toBe(4);
    expect(nationStars('FRA')).toBe(3);
    expect(nationStars('POR')).toBe(3);
    expect(nationStars('BEL')).toBe(2);
    expect(nationStars('NOR')).toBe(2);
    expect(nationStars('GRE')).toBe(1);
    expect(nationStars('POL')).toBe(1);
    // A stronger rank never has fewer stars or a weaker league.
    const byRank = [...NATION_IDS].sort((a, b) => NATIONS[a].rank - NATIONS[b].rank);
    for (let i = 1; i < byRank.length; i++) expect(nationStars(byRank[i])).toBeLessThanOrEqual(nationStars(byRank[i - 1]));
    for (const n of NATION_IDS) for (const m of NATION_IDS) {
      if (nationStars(n) > nationStars(m)) expect(NATIONS[n].strength, `${n} above ${m}`).toBeGreaterThanOrEqual(NATIONS[m].strength);
    }
  });

  it('puts a full tier between England and the weakest nations', () => {
    expect(NATIONS.ENG.strength - NATIONS.POL.strength).toBe(TIER_QUALITY[4] - TIER_QUALITY[5] + 1);
  });

  it('starts the first squad further behind the fifth tier in a harder nation', () => {
    const hard = startGap('ENG');
    const middle = startGap('BEL');
    const gentle = startGap('POL');
    const want = (stars: number) => NATION_DIFFICULTY.startGap[stars];
    expect(hard - middle).toBeGreaterThan(want(5) - want(2) - 1);
    expect(hard - middle).toBeLessThan(want(5) - want(2) + 1);
    expect(gentle - middle).toBeGreaterThan(want(1) - want(2) - 1);
    expect(gentle - middle).toBeLessThan(want(1) - want(2) + 1);
  });

  it('spreads the clubs of a tier further apart in a harder nation', () => {
    const hard = tierSpread('ENG');
    const middle = tierSpread('BEL');
    const gentle = tierSpread('POL');
    expect(hard).toBeGreaterThan(middle * 1.1);
    expect(middle).toBeGreaterThan(gentle * 1.05);
  });
});
