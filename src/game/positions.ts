import type { FormationId, Position } from './types';

// Pitch coordinates (x: 0 left to 4 right, y: 0 own goal to 5 opposition goal)
// used to judge how far a player is from their natural position.
const COORDS: Record<Position, [number, number]> = {
  GK: [2, 0],
  CD: [2, 1],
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
  '4-4-2': ['GK', 'LB', 'CD', 'CD', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST'],
  '4-3-3': ['GK', 'LB', 'CD', 'CD', 'RB', 'CM', 'CDM', 'CM', 'LW', 'ST', 'RW'],
  '4-2-3-1': ['GK', 'LB', 'CD', 'CD', 'RB', 'CDM', 'CDM', 'LW', 'CAM', 'RW', 'ST'],
  '3-5-2': ['GK', 'CD', 'CD', 'CD', 'LWB', 'CM', 'CDM', 'CM', 'RWB', 'ST', 'ST'],
  '5-3-2': ['GK', 'LWB', 'CD', 'CD', 'CD', 'RWB', 'CM', 'CM', 'CM', 'ST', 'ST'],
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
  // Nearby (RW to RM, d ~1) costs ~6%; distant (CD to ST, d ~3.6) costs ~35%.
  return Math.max(0.6, 1 - (0.06 * best + 0.02 * best * best));
}

export type Line = 'GK' | 'DEF' | 'MID' | 'ATT';

export function lineOf(p: Position): Line {
  if (p === 'GK') return 'GK';
  if (['CD', 'LB', 'RB', 'LWB', 'RWB'].includes(p)) return 'DEF';
  if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p)) return 'MID';
  return 'ATT';
}

/** Positions a player of a main position is commonly also able to play. */
export const SECONDARY: Record<Position, Position[]> = {
  GK: [],
  CD: ['CDM', 'RB', 'LB'],
  LB: ['LWB', 'LM', 'CD'],
  RB: ['RWB', 'RM', 'CD'],
  LWB: ['LB', 'LM'],
  RWB: ['RB', 'RM'],
  CDM: ['CM', 'CD'],
  CM: ['CDM', 'CAM'],
  CAM: ['CM', 'ST', 'LW', 'RW'],
  LM: ['LW', 'LB', 'CM'],
  RM: ['RW', 'RB', 'CM'],
  LW: ['LM', 'ST', 'RW'],
  RW: ['RM', 'ST', 'LW'],
  ST: ['CAM', 'LW', 'RW'],
};
