import { NATIONS } from './nations';
import { worldNames } from './nameRegistry';
import { fullNameOf, generateName } from './personNames';
import type { Rng } from './rng';
import type { GameState, NationId, Position, Staff, StaffRole } from './types';
import { lineOf } from './positions';

export const STAFF_ROLES: StaffRole[] = ['Scout', 'Head of Youth', 'Physio', 'GK coach', 'DEF coach', 'MID coach', 'ATT coach'];

export const ROLE_EFFECT: Record<StaffRole, string> = {
  Scout: 'Finds players and narrows their rating bands. Covers one region.',
  'Head of Youth': 'Better youngsters in the yearly youth intake.',
  Physio: 'Injured players return sooner.',
  'GK coach': 'Goalkeepers improve faster.',
  'DEF coach': 'Defenders improve faster.',
  'MID coach': 'Midfielders improve faster.',
  'ATT coach': 'Attackers improve faster.',
};

/** Most scouts you can employ; every other role is one person. */
export const MAX_SCOUTS = 4;

/** Weekly wage for a member of staff of a given star rating. */
export function staffWage(stars: number, nation: NationId): number {
  const base = [0, 180, 420, 900, 1900, 3800][stars];
  return Math.round((base * NATIONS[nation].money) / 10) * 10;
}

/** Weeks of wages paid when you let someone go. */
export const STAFF_PAYOFF_WEEKS = 8;

/** The best staff will only join clubs with enough reputation. */
export function maxStarsFor(reputation: number): number {
  return Math.max(2, Math.min(5, 1 + Math.floor(reputation / 18)));
}

/** `world` holds names already in use, to keep the new name unique. */
export function createStaff(rng: Rng, id: number, role: StaffRole, stars: number, nation: NationId, world?: Set<string>): Staff {
  const n = generateName(rng, rng.chance(0.8) ? nation : 'RoW', { taken: { world } });
  return { id, name: fullNameOf(n), role, stars, wage: staffWage(stars, nation), age: rng.int(28, 62) };
}

/** A fresh list of people available to hire, shaped by the club's reputation. */
export function refreshStaffMarket(state: GameState, rng: Rng): void {
  const club = state.clubs[state.playerClubId];
  const cap = maxStarsFor(club.reputation);
  const market: Staff[] = [];
  for (const role of STAFF_ROLES) {
    const count = role === 'Scout' ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const stars = Math.max(1, Math.min(cap, Math.round(rng.range(1, cap + 0.49))));
      market.push(createStaff(rng, state.nextId++, role, stars, state.nation, worldNames(state)));
    }
  }
  state.staffMarket = market.sort((a, b) => a.role.localeCompare(b.role) || b.stars - a.stars);
}

export function staffOf(state: GameState, role: StaffRole): Staff[] {
  return (state.staff ?? []).filter((s) => s.role === role);
}

export function bestStars(state: GameState, role: StaffRole): number {
  return Math.max(0, ...staffOf(state, role).map((s) => s.stars));
}

const COACH_FOR_LINE: Record<string, StaffRole> = { GK: 'GK coach', DEF: 'DEF coach', MID: 'MID coach', ATT: 'ATT coach' };

/** Growth multiplier for a player of the player club from the matching coach (no coach = 0.85). */
export function coachFactor(state: GameState, position: Position): number {
  return 0.85 + 0.08 * bestStars(state, COACH_FOR_LINE[lineOf(position)]);
}

/** Injury length multiplier from the physio. */
export function physioFactor(state: GameState): number {
  return 1 - 0.08 * bestStars(state, 'Physio');
}

export function hireStaff(state: GameState, staffId: number): string | null {
  const s = state.staffMarket.find((x) => x.id === staffId);
  if (!s) return 'That person is no longer available.';
  const same = staffOf(state, s.role);
  if (s.role === 'Scout' && same.length >= MAX_SCOUTS) return `You already have ${MAX_SCOUTS} scouts.`;
  if (s.role !== 'Scout' && same.length > 0) return `You already have a ${s.role}. Let them go first.`;
  state.staff.push(s);
  state.staffMarket = state.staffMarket.filter((x) => x.id !== staffId);
  return null;
}

export function fireStaff(state: GameState, staffId: number): number {
  const s = state.staff.find((x) => x.id === staffId);
  if (!s) return 0;
  const payoff = s.wage * STAFF_PAYOFF_WEEKS;
  state.staff = state.staff.filter((x) => x.id !== staffId);
  state.scouting.assignments = state.scouting.assignments.filter((a) => a.scoutId !== staffId);
  return payoff;
}
