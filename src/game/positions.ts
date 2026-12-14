import type { FormationId, Position } from './types';

// Pitch coordinates (x: 0 left to 4 right, y: 0 own goal to 5 opposition goal)
// used to judge how far a player is from their natural position.
const COORDS: Record<Position, [number, number]> = {
  GK: [2, 0],
  CB: [2, 1],
  LB: [0, 1.3],
  RB: [4, 1.3],
  LWB: [0, 2],
  RWB: [4, 2],
  CDM: [2, 2],
  CM: [2, 2.8],
  CAM: [2, 3.6],
  LM: [0, 3],
  RM: [4, 3],
  LW: [0, 4],
  RW: [4, 4],
  ST: [2, 4.6],
};

export const ALL_POSITIONS = Object.keys(COORDS) as Position[];

export const FORMATIONS: Record<FormationId, Position[]> = {
  '4-4-2': ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST'],
  '4-3-3': ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CDM', 'CM', 'LW', 'ST', 'RW'],
  '4-2-3-1': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CDM', 'LW', 'CAM', 'RW', 'ST'],
  '3-5-2': ['GK', 'CB', 'CB', 'CB', 'LWB', 'CM', 'CDM', 'CM', 'RWB', 'ST', 'ST'],
  '5-3-2': ['GK', 'LWB', 'CB', 'CB', 'CB', 'RWB', 'CM', 'CM', 'CM', 'ST', 'ST'],
};

export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

/** Rating multiplier for playing `slot` when the player's positions are `natural`. */
export function positionFactor(natural: Position[], slot: Position): number {
  if (natural.includes(slot)) return 1;
  if (slot === 'GK' || natural.every((p) => p === 'GK')) return 0.35;
  const [sx, sy] = COORDS[slot];
  let best = Infinity;
  for (const p of natural) {
    if (p === 'GK') continue;
    const [px, py] = COORDS[p];
    const d = Math.hypot((sx - px) * 0.6, sy - py);
    best = Math.min(best, d);
  }
  // Nearby (RW to RM, d ~1) costs ~6%; distant (CB to ST, d ~3.6) costs ~35%.
  return Math.max(0.6, 1 - (0.06 * best + 0.02 * best * best));
}

export type Line = 'GK' | 'DEF' | 'MID' | 'ATT';

export function lineOf(p: Position): Line {
  if (p === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p)) return 'DEF';
  if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p)) return 'MID';
  return 'ATT';
}

/** Positions a player of a main position is commonly also able to play. */
export const SECONDARY: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'RB', 'LB'],
  LB: ['LWB', 'LM', 'CB'],
  RB: ['RWB', 'RM', 'CB'],
  LWB: ['LB', 'LM'],
  RWB: ['RB', 'RM'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM'],
  CAM: ['CM', 'ST', 'LW', 'RW'],
  LM: ['LW', 'LB', 'CM'],
  RM: ['RW', 'RB', 'CM'],
  LW: ['LM', 'ST', 'RW'],
  RW: ['RM', 'ST', 'LW'],
  ST: ['CAM', 'LW', 'RW'],
};

const RENAMED: Record<string, Position> = { CD: 'CB' };
const POSITION_LISTS = new Set(['positions', 'windowWishes']);
const POSITION_VALUES = new Set(['slot', 'position']);

/**
 * Saves from before centre-backs were called CB still say CD. Walks the save
 * once and renames every stored position: players' positions, line-up slots
 * in past matches, scout filters and the wishlist.
 */
export function migratePositions(state: object): void {
  const seen = new Set<object>();
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    for (const [key, value] of Object.entries(obj)) {
      if (POSITION_LISTS.has(key) && Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) if (typeof value[i] === 'string' && RENAMED[value[i]]) value[i] = RENAMED[value[i]];
      } else if (POSITION_VALUES.has(key) && typeof value === 'string' && RENAMED[value]) {
        obj[key] = RENAMED[value];
      } else {
        walk(value);
      }
    }
  };
  walk(state);
}
