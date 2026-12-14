import { atmosphereFor, bondsEffect, squadInfluences, type Influence } from './dressingRoom';
import { FORMATIONS } from './positions';
import type { Bond, Manager, Player } from './types';

export interface ChemistryFactor {
  label: string;
  value: number; // positive helps, negative hurts
}

export interface PlayerChemistry {
  value: number; // 0-100
  factors: ChemistryFactor[];
}

const BASE = 62;

/** Extra dressing-room context. Influences are worked out from the squad when missing; bonds only exist at the player club. */
export interface ChemistryContext {
  bonds?: Bond[];
  influences?: Map<number, Influence>;
}

export const ATMOSPHERE_LABEL = 'Dressing room atmosphere';
export const BONDS_LABEL = 'Friendships and feuds';

/**
 * A player's fit with the squad and the manager. Each factor is shown to the
 * player as a plus or minus, so keep them few and readable.
 */
export function playerChemistry(p: Player, squad: Player[], manager: Manager | undefined, ctx: ChemistryContext = {}): PlayerChemistry {
  const others = squad.filter((o) => o.id !== p.id);
  const factors: ChemistryFactor[] = [];
  const bonds = ctx.bonds ?? [];

  // Personality fit with teammates. Leaders and hotheads around him count
  // through the dressing room atmosphere below.
  const egos = others.filter((o) => o.personality === 'Ego').length;
  let personality = 0;
  if (p.personality === 'Team player') personality += 4;
  if (p.personality === 'Loyal') personality += 2;
  if (p.personality === 'Mercenary') personality -= 1;
  if (p.personality === 'Hothead') personality -= 3;
  if (p.personality === 'Ego') personality -= Math.min(10, egos * 2.5);
  factors.push({ label: 'Personality fit with teammates', value: round(personality) });

  // The mood the rest of the dressing room gives off.
  const influences = ctx.influences ?? squadInfluences(squad, bonds);
  factors.push({ label: ATMOSPHERE_LABEL, value: round(atmosphereFor(p, squad, influences)) });

  // Named friends and feuds at the club (only shown when he has any).
  const bond = bondsEffect(p, squad, bonds);
  if (bond !== 0) factors.push({ label: BONDS_LABEL, value: round(bond) });

  // Relationship with the manager.
  let relation = 0;
  if (manager) {
    if (manager.personality === 'Hothead' && p.personality === 'Hothead') relation -= 5;
    if (manager.personality === 'Leader' && p.personality === 'Ego') relation -= 3;
    if (manager.personality === 'Team player' && p.personality === 'Team player') relation += 3;
    if (manager.personality === 'Ego' && p.personality === 'Ego') relation -= 4;
    if (manager.style === 'Youth developer' && p.age <= 22) relation += 4;
    if (manager.personality === 'Loyal' && p.personality === 'Loyal') relation += 2;
  }
  factors.push({ label: 'Relationship with the manager', value: round(relation) });

  // Fit with the manager's formation.
  if (manager) {
    const slots = FORMATIONS[manager.formation];
    const fits = p.positions.some((pos) => slots.includes(pos));
    factors.push({ label: "Fit with the manager's formation", value: fits ? 3 : -6 });
  }

  // Playing time compared with expectation (recentStarts decays, about 0-4).
  const actual = Math.min(1, p.recentStarts / 3.5);
  const gap = actual - p.expectedPlaytime;
  const time = gap >= 0 ? Math.min(4, gap * 8) : Math.max(-12, gap * 16);
  factors.push({ label: 'Playing time compared with what they expect', value: round(time) });

  // Wage compared with teammates of similar quality.
  const peers = others.filter((o) => Math.abs(o.rating - p.rating) <= 4);
  if (peers.length > 0) {
    const avg = peers.reduce((s, o) => s + o.wage, 0) / peers.length;
    const ratio = p.wage / avg;
    let wage = 0;
    if (ratio < 0.7) wage = -6;
    else if (ratio < 0.85) wage = -3;
    else if (ratio > 1.3) wage = 2;
    if (p.personality === 'Mercenary') wage *= 1.5;
    factors.push({ label: 'Wage compared with teammates of similar quality', value: round(wage) });
  }

  // Shared language or nationality.
  const sameLang = others.filter((o) => o.language === p.language).length;
  const sameNat = others.filter((o) => o.nationality === p.nationality).length;
  let shared = 0;
  if (sameLang === 0) shared = -8;
  else if (sameLang < 3) shared = -3;
  else shared = 2;
  if (sameNat >= 2 && p.nationality !== squadMajority(others)) shared += 1;
  factors.push({ label: 'Shared language or nationality', value: round(shared) });

  const value = Math.max(0, Math.min(100, BASE + factors.reduce((s, f) => s + f.value, 0) * 1.6));
  return { value: Math.round(value), factors };
}

function squadMajority(players: Player[]): string {
  const counts = new Map<string, number>();
  for (const p of players) counts.set(p.nationality, (counts.get(p.nationality) ?? 0) + 1);
  let best = '';
  let n = -1;
  for (const [k, v] of counts) if (v > n) [best, n] = [k, v];
  return best;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

export function teamChemistry(players: Player[], squad: Player[], manager: Manager | undefined, bonds: Bond[] = []): number {
  if (players.length === 0) return BASE;
  const ctx = { bonds, influences: squadInfluences(squad, bonds) };
  const total = players.reduce((s, p) => s + playerChemistry(p, squad, manager, ctx).value, 0);
  return total / players.length;
}
