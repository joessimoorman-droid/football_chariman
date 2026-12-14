import { describe, expect, it } from 'vitest';
import { effectiveRating, maxAssignment, pickLineup } from '../lineup';
import type { Manager, Player, Position } from '../types';

let nextId = 1;
function player(rating: number, positions: Position[]): Player {
  return { id: nextId++, positions, rating, fitness: 100, injuryWeeks: 0, banMatches: 0 } as unknown as Player;
}

describe('pickLineup', () => {
  it('moves a versatile defender to RB so a natural CD is not played out of position', () => {
    const squad = [
      player(60, ['GK']),
      player(62, ['LB']),
      player(70, ['CD']),
      player(57, ['CD']), // van Veen
      player(66, ['CD', 'CDM', 'RB']), // Oosterhuis
      player(60, ['LM']), player(60, ['CM']), player(60, ['CM']), player(60, ['RM']),
      player(60, ['ST']), player(60, ['ST']),
    ];
    const manager = { formation: '4-4-2' } as Manager;
    const { starters } = pickLineup(squad, manager);
    const byId = new Map(squad.map((p) => [p.id, p]));
    for (const e of starters) {
      expect(byId.get(e.playerId)!.positions).toContain(e.slot);
    }
    const oosterhuis = squad[4];
    expect(starters.find((e) => e.playerId === oosterhuis.id)!.slot).toBe('RB');
    const total = starters.reduce((s, e) => s + effectiveRating(byId.get(e.playerId)!, e.slot), 0);
    expect(total).toBeCloseTo(60 + 62 + 70 + 57 + 66 + 60 * 6);
  });
});

describe('maxAssignment', () => {
  function brute(w: number[][]): number {
    const n = w.length, m = w[0].length;
    let best = -Infinity;
    const used = new Array(m).fill(false);
    const go = (i: number, acc: number) => {
      if (i === n) { best = Math.max(best, acc); return; }
      for (let j = 0; j < m; j++) {
        if (used[j]) continue;
        used[j] = true; go(i + 1, acc + w[i][j]); used[j] = false;
      }
    };
    go(0, 0);
    return best;
  }

  it('matches brute force on random matrices', () => {
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rand() * 5);
      const m = n + Math.floor(rand() * 3);
      const w = Array.from({ length: n }, () => Array.from({ length: m }, () => Math.round(rand() * 100)));
      const a = maxAssignment(w);
      expect(new Set(a).size).toBe(n);
      expect(a.reduce((s, j, i) => s + w[i][j], 0)).toBeCloseTo(brute(w));
    }
  });

  it('leaves rows empty when there are fewer columns', () => {
    const a = maxAssignment([[5, 1], [9, 2], [1, 1]]);
    expect(a.filter((j) => j >= 0).sort()).toEqual([0, 1]);
    expect(a[1]).toBe(0);
  });
});
