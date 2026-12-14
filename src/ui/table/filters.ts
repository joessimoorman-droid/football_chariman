import type { Position } from '../../game/types';
import { lineOf, type Line } from '../../game/positions';

/** A min/max pair as the user typed it. Empty strings mean "no limit". */
export interface RangeInput {
  min: string;
  max: string;
}

export interface TableFilterState {
  name: string;
  /** A single position ("CM") or a whole line ("line:DEF"). */
  position: '' | Position | `line:${Line}`;
  ranges: Record<string, RangeInput>;
}

export const EMPTY_FILTERS: TableFilterState = { name: '', position: '', ranges: {} };

/**
 * Reads a number the way people write money: "50k", "1.5m", "2,000,000", "€300k".
 * Returns null for an empty or unreadable value.
 */
export function parseAmount(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/[^0-9.,kmb-]/g, '').replace(/,/g, '');
  if (!t) return null;
  const m = /^(-?\d*\.?\d+)([kmb]?)$/.exec(t);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const mult = m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : m[2] === 'b' ? 1e9 : 1;
  return n * mult;
}

export function inRange(value: number, r: RangeInput | undefined): boolean {
  if (!r) return true;
  const lo = parseAmount(r.min);
  const hi = parseAmount(r.max);
  if (lo !== null && value < lo) return false;
  if (hi !== null && value > hi) return false;
  return true;
}

export function matchesPosition(positions: Position[], filter: TableFilterState['position']): boolean {
  if (!filter) return true;
  if (filter.startsWith('line:')) {
    const line = filter.slice(5) as Line;
    return positions.some((p) => lineOf(p) === line);
  }
  return positions.includes(filter as Position);
}

export function matchesName(fullName: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || fullName.toLowerCase().includes(q);
}

/** How many filters are switched on, for the "Filters (3)" button. */
export function activeFilterCount(f: TableFilterState): number {
  let n = 0;
  if (f.name.trim()) n++;
  if (f.position) n++;
  for (const r of Object.values(f.ranges)) {
    if (parseAmount(r.min) !== null || parseAmount(r.max) !== null) n++;
  }
  return n;
}
