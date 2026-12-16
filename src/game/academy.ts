import { clubWageFor, SQUAD, TIER_QUALITY } from './config';
import { PRESEASON_WEEKS } from './league';
import { leagueWeeks, NATIONS } from './nations';
import { nameTaken } from './nameRegistry';
import { createPlayer, fullName, setExpectations, SQUAD_TEMPLATE } from './players';
import type { Rng } from './rng';
import { bestStars } from './staff';
import type { GameState, Player, Position } from './types';

/** Academy players leave at this age unless promoted. */
export const ACADEMY_LEAVE_AGE = 19;

export function academyPlaces(level: number): number {
  return 4 + level * 2;
}

export function intakeWeek(state: GameState): number {
  return PRESEASON_WEEKS + Math.floor(leagueWeeks(state.nation) * 0.7);
}

export function academyOf(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === state.playerClubId && p.academy && !p.loan);
}

export function firstTeamOf(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === state.playerClubId && !p.academy && !p.loan);
}

/**
 * The spring intake: 3 to 6 youngsters into the academy. A bigger academy and
 * a better Head of Youth bring more, and better ones; now and then one is a gem.
 */
export function youthIntake(state: GameState, rng: Rng): Player[] {
  const club = state.clubs[state.playerClubId];
  const hoy = bestStars(state, 'Head of Youth');
  const count = Math.min(6, 3 + Math.floor(club.academy / 4) + (hoy >= 4 ? 1 : 0));
  const tier = state.groups.find((g) => g.clubIds.includes(club.id))!.tier;
  const base = TIER_QUALITY[tier] + NATIONS[state.nation].strength;
  const out: Player[] = [];
  for (let i = 0; i < count; i++) {
    const p = createPlayer(rng, {
      id: state.nextId++,
      clubId: club.id,
      nation: state.nation,
      position: rng.pick(SQUAD_TEMPLATE),
      age: rng.int(15, 17),
      // Youngsters start well below the first team, closer with a good academy.
      rating: Math.min(base - 6, 26 + club.academy * 1.8 + hoy * 1.2),
    }, nameTaken(state, club.id));
    const gem = rng.chance(0.03 + club.academy * 0.006 + hoy * 0.01);
    p.potential = Math.min(97, Math.max(p.rating + 8, base + rng.range(-8, 10) + club.academy * 1.3 + hoy * 2 + (gem ? rng.range(12, 22) : 0)));
    p.academy = true;
    p.seasonStartRating = p.rating;
    p.wage = Math.round(clubWageFor(state, p.rating) * 0.3);
    p.contractYears = 3;
    state.players[p.id] = p;
    out.push(p);
  }
  return out;
}

/** Youngsters an AI club brings through each summer: two, three with a decent academy, four with a great one. */
export function aiIntakeSize(academy: number): number {
  return 2 + (academy >= 4 ? 1 : 0) + (academy >= 8 ? 1 : 0);
}

/**
 * A youngster from an AI club's own academy, straight into its first team.
 * Like your intake, quality and potential follow the club's academy level.
 * This is the only way AI clubs get new players besides transfers.
 */
export function aiYouthPlayer(state: GameState, rng: Rng, clubId: number, position: Position): Player {
  const club = state.clubs[clubId];
  const tier = state.groups.find((g) => g.clubIds.includes(clubId))?.tier ?? 5;
  const base = TIER_QUALITY[tier] + NATIONS[state.nation].strength;
  const p = createPlayer(rng, {
    id: state.nextId++,
    clubId,
    nation: state.nation,
    position,
    age: rng.int(17, 18),
    rating: Math.min(base - 6, 26 + club.academy * 1.8 + rng.range(0, 6)),
  }, nameTaken(state, clubId));
  const gem = rng.chance(0.03 + club.academy * 0.006);
  p.potential = Math.min(97, Math.max(p.rating + 8, base + rng.range(-8, 10) + club.academy * 1.3 + (gem ? rng.range(12, 22) : 0)));
  p.seasonStartRating = p.rating;
  p.wage = Math.round(clubWageFor(state, p.rating) * 0.5);
  p.contractYears = 3;
  state.players[p.id] = p;
  return p;
}

export function promoteToFirstTeam(state: GameState, playerId: number): string | null {
  const p = state.players[playerId];
  if (!p?.academy || p.loan) return null;
  if (firstTeamOf(state).length >= SQUAD.maxSize) return `The first team is full (${SQUAD.maxSize}). Sell or release someone first.`;
  p.academy = false;
  p.homegrown = true;
  p.wage = Math.max(p.wage, Math.round(clubWageFor(state, p.rating) * 0.7));
  p.contractYears = Math.max(p.contractYears, 3);
  setExpectations(firstTeamOf(state));
  return null;
}

export function releaseFromAcademy(state: GameState, playerId: number): void {
  const p = state.players[playerId];
  if (!p) return;
  p.clubId = 0;
  p.academy = false;
  p.loan = undefined;
  p.contractYears = 0;
}

/**
 * Youngsters who will be too old for the academy when the next season starts
 * (everyone ages a year over the summer). Loaned-out ones count too: they come
 * back at the end of the season and then leave.
 */
export function academyLeavers(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === state.playerClubId && p.academy && p.age >= ACADEMY_LEAVE_AGE - 1);
}

/** Pop-up text naming the youngsters about to leave, or null when nobody is. */
export function academyLeaverWarning(state: GameState, when: string): string | null {
  const leavers = academyLeavers(state);
  if (!leavers.length) return null;
  const names = leavers.map((p) => `${fullName(p)} (${p.positions[0]}, ${p.age})`).join(', ');
  const verb = leavers.length === 1 ? 'turns' : 'turn';
  return `${names} ${verb} ${ACADEMY_LEAVE_AGE} over the summer and will leave the academy for nothing ${when}. Promote ${leavers.length === 1 ? 'him' : 'them'} to the first team under Squad → Academy to keep ${leavers.length === 1 ? 'him' : 'them'}.`;
}

/** Season start: academy graduates who are too old leave, and places are capped. */
export function academySeasonStart(state: GameState): string[] {
  const club = state.clubs[state.playerClubId];
  const leaving = academyOf(state).filter((p) => p.age >= ACADEMY_LEAVE_AGE);
  for (const p of leaving) releaseFromAcademy(state, p.id);
  const lines: string[] = [];
  if (leaving.length) lines.push(`Too old for the academy and not promoted: ${leaving.map(fullName).join(', ')} leave.`);
  const places = academyPlaces(club.academy);
  const extra = academyOf(state).sort((a, b) => a.potential - b.potential).slice(0, Math.max(0, academyOf(state).length - places));
  for (const p of extra) releaseFromAcademy(state, p.id);
  if (extra.length) lines.push(`The academy only has ${places} places, so ${extra.map(fullName).join(', ')} were let go.`);
  return lines;
}
