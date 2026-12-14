import { SQUAD } from './config';
import { FORMATIONS, positionFactor } from './positions';
import type { LineupEntry, Manager, Player, Position } from './types';

export interface Lineup {
  starters: LineupEntry[];
  bench: number[];
}

export function isAvailable(p: Player): boolean {
  return p.injuryWeeks <= 0 && p.banMatches <= 0;
}

/** Rating a player brings to a slot today, after position and fitness. */
export function effectiveRating(p: Player, slot: Position): number {
  return p.rating * positionFactor(p.positions, slot) * (0.85 + 0.15 * (p.fitness / 100));
}

/**
 * The manager's pick: the assignment of players to the formation's slots that
 * gives the highest total score, resting tired players when there is cover.
 * Solved exactly (Hungarian algorithm), so a player with a second position is
 * moved there when that frees a slot for someone in his natural one, instead
 * of the strongest player taking a slot first and leaving others out of position.
 * Deterministic, so the pre-match screen shows the same lineup the match uses.
 */
export function pickLineup(squad: Player[], manager: Manager): Lineup {
  const slots = FORMATIONS[manager.formation];
  const available = squad.filter(isAvailable).sort((a, b) => a.id - b.id);
  const score = (p: Player, slot: Position) => {
    let s = effectiveRating(p, slot);
    if (p.fitness < SQUAD.restBelow) s *= 0.85;
    return s;
  };
  const scores = slots.map((slot) => available.map((p) => score(p, slot)));
  const assignment = maxAssignment(scores);

  const filled = new Map<number, Player>();
  const used = new Set<number>();
  assignment.forEach((col, slotIndex) => {
    if (col < 0) return;
    const p = available[col];
    filled.set(slotIndex, p);
    used.add(p.id);
  });

  const starters: LineupEntry[] = slots
    .map((slot, i) => ({ slot, player: filled.get(i) }))
    .filter((e): e is { slot: Position; player: Player } => !!e.player)
    .map((e) => ({ playerId: e.player.id, slot: e.slot }));

  const rest = available
    .filter((p) => !used.has(p.id))
    .sort((a, b) => b.rating * (b.fitness / 100) - a.rating * (a.fitness / 100));
  // Always name a reserve keeper on the bench when there is one.
  const spareKeeper = rest.find((p) => p.positions.includes('GK'));
  const bench = (spareKeeper ? [spareKeeper, ...rest.filter((p) => p !== spareKeeper).slice(0, 6)] : rest.slice(0, 7)).map((p) => p.id);

  return { starters, bench };
}

/** Average rating of the XI in their slots. Missing players count as 20. */
export function lineupRating(starters: LineupEntry[], players: Record<number, Player>): number {
  let total = 0;
  for (const e of starters) total += effectiveRating(players[e.playerId], e.slot);
  total += (11 - starters.length) * 20;
  return total / 11;
}

/**
 * Maximum-weight assignment of rows to distinct columns (Hungarian algorithm,
 * O(n^2 m)). Returns, for each row, its column, or -1 when there are fewer
 * columns than rows and the row is left empty.
 */
export function maxAssignment(weights: number[][]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const realCols = weights[0].length;
  // Pad with zero-weight dummy columns so every row can be matched.
  const m = Math.max(realCols, n);
  const cost = (i: number, j: number) => (j < realCols ? -weights[i][j] : 0);

  // 1-indexed potentials and matching, column 0 is the virtual start.
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const match = new Array<number>(m + 1).fill(0); // column -> row
  const way = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    match[0] = i;
    let j0 = 0;
    const minv = new Array<number>(m + 1).fill(Infinity);
    const done = new Array<boolean>(m + 1).fill(false);
    do {
      done[j0] = true;
      const i0 = match[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (done[j]) continue;
        const cur = cost(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (done[j]) {
          u[match[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (match[j0] !== 0);
    do {
      const j1 = way[j0];
      match[j0] = match[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const result = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) {
    if (match[j] !== 0 && j - 1 < realCols) result[match[j] - 1] = j - 1;
  }
  return result;
}
