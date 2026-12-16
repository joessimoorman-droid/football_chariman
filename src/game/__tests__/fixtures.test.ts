import { describe, expect, it } from 'vitest';
import { makeFixtures, PRESEASON_WEEKS } from '../league';
import { matchdays } from '../nations';
import { Rng } from '../rng';

function fixtures(size: number, meet: 2 | 3 | 4) {
  const ids = Array.from({ length: size }, (_, i) => i + 1);
  let next = 1000;
  const weeks = matchdays(size, meet);
  return { ids, weeks, list: makeFixtures(new Rng(7), ids, weeks, () => next++, meet) };
}

describe('league fixtures', () => {
  for (const [size, meet] of [[20, 2], [17, 2], [12, 3], [10, 4], [11, 3]] as const) {
    it(`${size} clubs meeting ${meet} times: every pair meets ${meet} times, one match a week, home games shared out`, () => {
      const { ids, weeks, list } = fixtures(size, meet);
      expect(list).toHaveLength((size * (size - 1) * meet) / 2);
      const pairs = new Map<string, { n: number; home: Map<number, number> }>();
      for (const f of list) {
        const key = [f.home, f.away].sort((a, b) => a - b).join('-');
        const p = pairs.get(key) ?? { n: 0, home: new Map() };
        p.n++;
        p.home.set(f.home, (p.home.get(f.home) ?? 0) + 1);
        pairs.set(key, p);
        expect(f.week).toBeGreaterThanOrEqual(PRESEASON_WEEKS);
        expect(f.week).toBeLessThan(PRESEASON_WEEKS + weeks);
      }
      expect(pairs.size).toBe((size * (size - 1)) / 2);
      for (const p of pairs.values()) {
        expect(p.n).toBe(meet);
        // Each club hosts the other at least floor(meet / 2) times.
        for (const h of p.home.values()) expect(h).toBeGreaterThanOrEqual(Math.floor(meet / 2));
      }
      for (const id of ids) {
        const mine = list.filter((f) => f.home === id || f.away === id);
        expect(mine).toHaveLength((size - 1) * meet);
        expect(new Set(mine.map((f) => f.week)).size).toBe(mine.length);
        const home = mine.filter((f) => f.home === id).length;
        expect(Math.abs(home - mine.length / 2)).toBeLessThanOrEqual(meet % 2 === 0 ? 0 : 2);
      }
    });
  }
});
