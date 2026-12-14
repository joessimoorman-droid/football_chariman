import type { ReactNode } from 'react';
import { formatMoney, formatWage } from '../../game/engine';
import { band, bandMid, type Band } from '../../game/scouting';
import type { GameState, Player } from '../../game/types';
import type { Column, RangeFilter } from './PlayerTable';

export function ratingClass(r: number): string {
  return r >= 78 ? 'r-elite' : r >= 66 ? 'r-good' : r >= 56 ? 'r-ok' : r >= 46 ? 'r-mid' : r >= 38 ? 'r-weak' : 'r-low';
}

/** A rating, or a scouted range of ratings, coloured by its middle. */
export function BandPill({ lo, hi }: { lo: number; hi: number }) {
  return <span className={`rating-pill tp ${ratingClass((lo + hi) / 2)} ${lo === hi ? '' : 'est'}`}>{lo === hi ? lo : `${lo}–${hi}`}</span>;
}

export function potMid(b: Band): number {
  return (b.potLo + b.potHi) / 2;
}

/** Weekly wages shown in the period the player picked in settings. */
export function wageMult(g: GameState): number {
  return g.settings.wagePeriod === 'week' ? 1 : g.settings.wagePeriod === 'month' ? 52 / 12 : 52;
}

function wageUnit(g: GameState): string {
  return g.settings.wagePeriod === 'week' ? 'per week' : g.settings.wagePeriod === 'month' ? 'per month' : 'per year';
}

/** Bands are computed once per render and shared by every column that needs them. */
export function bandCache(g: GameState): (p: Player) => Band {
  const cache = new Map<number, Band>();
  return (p) => {
    let b = cache.get(p.id);
    if (!b) {
      b = band(g, p);
      cache.set(p.id, b);
    }
    return b;
  };
}

export function nameCol(tags?: (p: Player) => ReactNode): Column {
  return {
    id: 'name',
    label: 'Name',
    sort: (p) => `${p.lastName} ${p.firstName}`,
    className: 'name-col',
    render: (p) => (
      <span className="tname">
        <span className="tname-text">
          {p.firstName.charAt(0)}. {p.lastName}
        </span>
        {tags?.(p)}
      </span>
    ),
  };
}

export const posCol: Column = {
  id: 'pos',
  label: 'Pos',
  title: 'Positions',
  sort: (p) => p.positions.join(' '),
  render: (p) => <span className="tpos">{p.positions.join(' ')}</span>,
};

export const ageCol: Column = { id: 'age', label: 'Age', sort: (p) => p.age, render: (p) => p.age };

export function ovrCol(b: (p: Player) => Band): Column {
  return {
    id: 'ovr',
    label: 'Ovr',
    title: 'Overall rating. Ranges are your scouts’ estimate; they narrow the longer a player is watched.',
    sort: (p) => bandMid(b(p)),
    render: (p) => <BandPill lo={b(p).lo} hi={b(p).hi} />,
  };
}

export function potCol(b: (p: Player) => Band): Column {
  return {
    id: 'pot',
    label: 'Pot',
    title: 'Potential: how good they could become. Always an estimate.',
    sort: (p) => potMid(b(p)),
    render: (p) => <BandPill lo={b(p).potLo} hi={b(p).potHi} />,
  };
}

export function moneyCol(g: GameState, id: string, label: string, get: (p: Player) => number, title?: string, zero = 'Free'): Column {
  return { id, label, title, align: 'right', sort: get, render: (p) => (get(p) ? formatMoney(g, get(p)) : zero) };
}

export function wageCol(g: GameState, get: (p: Player) => number = (p) => p.wage, label = 'Wage', title?: string): Column {
  const short = g.settings.wagePeriod === 'week' ? '/wk' : g.settings.wagePeriod === 'month' ? '/mo' : '/yr';
  return { id: 'wage', label: label + short, title: title ?? `Wage ${wageUnit(g)}`, align: 'right', sort: get, render: (p) => formatWage(g, get(p)).replace(/\/(wk|mo|yr)$/, '') };
}

// ---------- filters ----------

export const ageFilter: RangeFilter = { id: 'age', label: 'Age', get: (p) => p.age };

export function ovrFilter(b: (p: Player) => Band): RangeFilter {
  return { id: 'ovr', label: 'Overall', get: (p) => bandMid(b(p)), hint: 'Scouted ranges are compared by their middle value.' };
}

export function potFilter(b: (p: Player) => Band): RangeFilter {
  return { id: 'pot', label: 'Potential', get: (p) => potMid(b(p)), hint: 'Potential ranges are compared by their middle value.' };
}

export function moneyFilter(id: string, label: string, get: (p: Player) => number): RangeFilter {
  return { id, label, get, money: true, hint: 'Type amounts like 50k or 1.5m' };
}

export function wageFilter(g: GameState, get: (p: Player) => number = (p) => p.wage): RangeFilter {
  const m = wageMult(g);
  return { id: 'wage', label: `Wage ${wageUnit(g)}`, get: (p) => get(p) * m, money: true, hint: 'Type amounts like 500 or 1.2k' };
}
