import { roundNice } from './config';
import { addMoney } from './finance';
import { NATIONS } from './nations';
import type { Club, GameState, NationId, Project, ProjectKind, Stadium, Stand, StandName } from './types';

/** Capacity of one stand at each level, standing. Seats take a fifth of the space. */
export const STAND_CAPACITY = [250, 500, 900, 1500, 2500, 4000, 6500, 10000, 14000, 20000];
export const MAX_STAND_LEVEL = STAND_CAPACITY.length - 1;
export const SEATED_FACTOR = 0.8;
/** Share of a stand's capacity still usable while builders are in. */
export const WORKS_CAPACITY = 0.3;
export const STAND_NAMES: StandName[] = ['North', 'East', 'South', 'West'];

export function standCapacity(s: Stand): number {
  return Math.round(STAND_CAPACITY[s.level] * (s.seated ? SEATED_FACTOR : 1));
}

function standBusy(st: Stadium, i: number): boolean {
  return st.projects.some((p) => p.stand === i);
}

export function stadiumCapacity(st: Stadium): number {
  return st.stands.reduce((sum, s, i) => sum + Math.round(standCapacity(s) * (standBusy(st, i) ? WORKS_CAPACITY : 1)), 0);
}

export function fullCapacity(st: Stadium): number {
  return st.stands.reduce((sum, s) => sum + standCapacity(s), 0);
}

/** True when every stand has builders in: home matches move to the opponent's ground. */
export function allStandsClosed(st: Stadium): boolean {
  return st.stands.every((_, i) => standBusy(st, i));
}

export function seatedShare(st: Stadium): number {
  const total = fullCapacity(st);
  return total ? st.stands.filter((s) => s.seated).reduce((a, s) => a + standCapacity(s), 0) / total : 0;
}

export function roofShare(st: Stadium): number {
  return st.stands.filter((s) => s.roof).length / 4;
}

/** Build a stadium that holds about `capacity`, as a starting point. */
export function stadiumFor(capacity: number, townName: string): Stadium {
  const stands: Stand[] = STAND_NAMES.map((name) => ({ name, level: 0, seated: false, roof: false }));
  let i = 0;
  while (stands.reduce((a, s) => a + standCapacity(s), 0) < capacity && stands.some((s) => s.level < MAX_STAND_LEVEL)) {
    // Main stands (East and West) grow first, like real grounds.
    const order = [1, 3, 0, 2];
    const s = stands[order[i % 4]];
    if (s.level < MAX_STAND_LEVEL) s.level++;
    i++;
  }
  if (capacity > 8000) stands[1].seated = stands[1].roof = true;
  return { name: `${townName} Park`, stands, pitch: 2, kiosks: 1, shop: 1, vip: 0, projects: [] };
}

// ---------- projects ----------

export interface ProjectOption {
  kind: ProjectKind;
  stand?: number;
  label: string;
  detail: string;
  cost: number;
  weeks: number;
  blocked?: string;
}

function money(nation: NationId): number {
  return NATIONS[nation].money;
}

export function projectOptions(state: GameState): ProjectOption[] {
  const st = state.stadium;
  const club = state.clubs[state.playerClubId];
  const m = money(state.nation);
  const out: ProjectOption[] = [];
  st.stands.forEach((s, i) => {
    const busy = standBusy(st, i) ? 'Builders are already working on this stand.' : undefined;
    if (s.level < MAX_STAND_LEVEL) {
      const added = Math.round((STAND_CAPACITY[s.level + 1] - STAND_CAPACITY[s.level]) * (s.seated ? SEATED_FACTOR : 1));
      out.push({
        kind: 'capacity', stand: i, label: `Expand the ${s.name} Stand`, detail: `+${added.toLocaleString()} places`,
        cost: roundNice(added * (s.seated ? 420 : 300) * m), weeks: 6 + s.level, blocked: busy,
      });
    }
    if (!s.seated && s.level >= 1) {
      out.push({
        kind: 'seats', stand: i, label: `Seats in the ${s.name} Stand`, detail: 'Fewer places, but every fan pays more and the board likes it',
        cost: roundNice(STAND_CAPACITY[s.level] * 140 * m), weeks: 4, blocked: busy,
      });
    }
    if (!s.roof && s.level >= 1) {
      out.push({
        kind: 'roof', stand: i, label: `Roof over the ${s.name} Stand`, detail: 'More fans turn up whatever the weather',
        cost: roundNice(STAND_CAPACITY[s.level] * 90 * m), weeks: 4, blocked: busy,
      });
    }
  });
  const busy = (k: ProjectKind) => (st.projects.some((p) => p.kind === k) ? 'Already being built.' : undefined);
  if (st.pitch < 5) out.push({ kind: 'pitch', label: 'Relay the pitch', detail: `Quality ${st.pitch} → ${st.pitch + 1}: fewer injuries and a stronger home advantage`, cost: roundNice(25_000 * st.pitch ** 2 * m), weeks: 2, blocked: busy('pitch') });
  if (st.kiosks < 3) out.push({ kind: 'kiosks', label: 'Food and drink kiosks', detail: `Level ${st.kiosks} → ${st.kiosks + 1}: more spent per fan`, cost: roundNice(30_000 * (st.kiosks + 1) ** 2 * m), weeks: 3, blocked: busy('kiosks') });
  if (st.shop < 3) out.push({ kind: 'shop', label: 'Club shop', detail: `Level ${st.shop} → ${st.shop + 1}: more shirts and scarves sold`, cost: roundNice(40_000 * (st.shop + 1) ** 2 * m), weeks: 4, blocked: busy('shop') });
  if (st.vip < 3) out.push({ kind: 'vip', label: 'VIP boxes', detail: `Level ${st.vip} → ${st.vip + 1}: 10 more boxes sold every home match`, cost: roundNice(120_000 * (st.vip + 1) ** 2 * m), weeks: 8, blocked: busy('vip') });
  if (club.trainingGround < 10) out.push({ kind: 'training', label: 'Training ground', detail: `Level ${club.trainingGround} → ${club.trainingGround + 1}: players improve faster`, cost: roundNice(50_000 * club.trainingGround ** 1.7 * m), weeks: 8, blocked: busy('training') });
  if (club.academy < 10) out.push({ kind: 'academy', label: 'Youth academy', detail: `Level ${club.academy} → ${club.academy + 1}: better and more youngsters, more academy places`, cost: roundNice(45_000 * club.academy ** 1.7 * m), weeks: 8, blocked: busy('academy') });
  return out;
}

/** Start building. Paid up front. */
export function startProject(state: GameState, o: ProjectOption): string | null {
  if (o.blocked) return o.blocked;
  const club = state.clubs[state.playerClubId];
  if (club.finances.balance < o.cost) return "You can't afford this yet.";
  addMoney(club, 'Construction', -o.cost);
  state.stadium.projects.push({ id: state.nextId++, kind: o.kind, stand: o.stand, weeksLeft: o.weeks, totalWeeks: o.weeks, cost: o.cost });
  club.stadiumCapacity = stadiumCapacity(state.stadium);
  return null;
}

/** Would this project leave every stand closed? Then the UI warns first. */
export function wouldCloseGround(state: GameState, o: ProjectOption): boolean {
  if (o.stand === undefined) return false;
  const st = state.stadium;
  return st.stands.every((_, i) => i === o.stand || standBusy(st, i));
}

export function projectLabel(state: GameState, p: Project): string {
  const s = p.stand !== undefined ? state.stadium.stands[p.stand].name : '';
  switch (p.kind) {
    case 'capacity': return `Expanding the ${s} Stand`;
    case 'seats': return `Seats in the ${s} Stand`;
    case 'roof': return `Roof over the ${s} Stand`;
    case 'pitch': return 'New pitch';
    case 'kiosks': return 'Food and drink kiosks';
    case 'shop': return 'Club shop';
    case 'vip': return 'VIP boxes';
    case 'training': return 'Training ground';
    case 'academy': return 'Youth academy';
  }
}

/** Advance building work by a week. Returns news lines for finished projects. */
export function tickProjects(state: GameState): string[] {
  const st = state.stadium;
  const club = state.clubs[state.playerClubId];
  const done: string[] = [];
  for (const p of st.projects) {
    p.weeksLeft--;
    if (p.weeksLeft > 0) continue;
    const s = p.stand !== undefined ? st.stands[p.stand] : undefined;
    if (p.kind === 'capacity' && s) s.level++;
    if (p.kind === 'seats' && s) s.seated = true;
    if (p.kind === 'roof' && s) s.roof = true;
    if (p.kind === 'pitch') st.pitch++;
    if (p.kind === 'kiosks') st.kiosks++;
    if (p.kind === 'shop') st.shop++;
    if (p.kind === 'vip') st.vip++;
    if (p.kind === 'training') club.trainingGround++;
    if (p.kind === 'academy') club.academy++;
    done.push(`${projectLabel(state, p)} is finished.`);
  }
  st.projects = st.projects.filter((p) => p.weeksLeft > 0);
  club.stadiumCapacity = stadiumCapacity(st);
  return done;
}

// ---------- income helpers ----------

/** Seated fans pay more for the same ticket. */
export function ticketMultiplier(st: Stadium): number {
  return 1 + 0.25 * seatedShare(st);
}

/** Roofs bring out more fans. */
export function demandMultiplier(st: Stadium): number {
  return 1 + 0.08 * roofShare(st);
}

export function foodPerFanMultiplier(st: Stadium): number {
  return 0.5 + 0.5 * st.kiosks;
}

export function shopMultiplier(st: Stadium): number {
  return 0.5 + 0.5 * st.shop;
}

export function vipIncomePerMatch(club: Club, st: Stadium, nation: NationId): number {
  const boxes = st.vip * 10;
  return Math.round(boxes * (150 + club.reputation * 25) * NATIONS[nation].money);
}

/** Pitch quality changes home advantage (strength points). */
export function pitchHomeBonus(st: Stadium): number {
  return (st.pitch - 2) * 1.5;
}

export function pitchInjuryFactor(st: Stadium): number {
  return 1.16 - st.pitch * 0.08;
}

/** Upkeep grows with capacity and facilities. */
export function stadiumUpkeepFor(st: Stadium): number {
  return Math.round(fullCapacity(st) * 0.12 + (st.kiosks + st.shop) * 60 + st.vip * 250);
}

/** Rough value of the ground, used for loan limits. */
export function stadiumValue(st: Stadium, nation: NationId): number {
  return roundNice((fullCapacity(st) * 350 + st.vip * 150_000 + (st.kiosks + st.shop) * 30_000) * NATIONS[nation].money);
}
