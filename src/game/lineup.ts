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
 * The manager's pick: best player for each slot of the formation, resting tired
 * players when there is cover. Deterministic, so the pre-match screen shows the
 * same lineup the match uses.
 */
export function pickLineup(squad: Player[], manager: Manager): Lineup {
  const slots = FORMATIONS[manager.formation];
  const available = squad.filter(isAvailable);
  const pairs: { slotIndex: number; player: Player; score: number }[] = [];
  slots.forEach((slot, slotIndex) => {
    for (const p of available) {
      let score = effectiveRating(p, slot);
      if (p.fitness < SQUAD.restBelow) score *= 0.85;
      pairs.push({ slotIndex, player: p, score });
    }
  });
  pairs.sort((a, b) => b.score - a.score || a.player.id - b.player.id);

  const filled = new Map<number, Player>();
  const used = new Set<number>();
  for (const pair of pairs) {
    if (filled.has(pair.slotIndex) || used.has(pair.player.id)) continue;
    filled.set(pair.slotIndex, pair.player);
    used.add(pair.player.id);
    if (filled.size === slots.length) break;
  }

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
