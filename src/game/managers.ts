import { managerWageFor, roundNice, TIER_QUALITY } from './config';
import { addMoney, formatMoney, formatWage } from './finance';
import { NATIONS } from './nations';
import type { Rng } from './rng';
import type { GameState, Manager } from './types';
import { worldNames } from './nameRegistry';
import { createManager } from './worldgen';

export const FREE_POOL = 8;

function tierOf(state: GameState, clubId: number): number {
  return state.groups.find((g) => g.clubIds.includes(clubId))?.tier ?? 5;
}

function levelQuality(state: GameState, tier: number): number {
  return TIER_QUALITY[tier] + NATIONS[state.nation].strength;
}

/** A caretaker steps in when a manager walks out or is poached. Old saves mark them by name only. */
export function isCaretaker(m: Manager): boolean {
  return m.name.endsWith('(caretaker)');
}

/** What it costs to sack a manager: half the wages left on the contract. Caretakers go for free. */
export function sackPayout(m: Manager): number {
  if (isCaretaker(m)) return 0;
  return roundNice(m.wage * 52 * Math.max(1, m.contractYears) * 0.5);
}

/** What another club wants before letting its manager go. */
export function buyoutFee(m: Manager): number {
  return roundNice(m.wage * 52 * 1.5 + Math.max(0, m.quality - 40) * 2000);
}

export function managerWageDemand(_state: GameState, m: Manager): number {
  return roundNice(Math.max(m.wage, managerWageFor(m.quality)) * (1 + (m.ambition - 3) * 0.08));
}

/** Ambitious, good managers want a club at a fitting level. */
export function managerRefuses(state: GameState, m: Manager): string | null {
  const club = state.clubs[state.playerClubId];
  const level = levelQuality(state, tierOf(state, club.id));
  const reach = level + 10 + club.reputation / 10 - (m.ambition - 3) * 3;
  if (m.quality > reach) return `${m.name} wants a bigger job than yours right now.`;
  return null;
}

/** Keep a pool of out-of-work managers to hire. */
export function topUpFreeManagers(state: GameState, rng: Rng): void {
  state.freeManagers = state.freeManagers.filter((id) => state.managers[id]);
  const used = new Set(Object.values(state.clubs).map((c) => c.managerId));
  state.freeManagers = state.freeManagers.filter((id) => !used.has(id));
  while (state.freeManagers.length < FREE_POOL) {
    const tier = rng.weighted([1, 2, 3, 4, 5], [1, 2, 3, 3, 3]);
    const id = state.nextId++;
    state.managers[id] = createManager(rng, id, state.nation, levelQuality(state, tier) + rng.normal() * 5, worldNames(state));
    state.freeManagers.push(id);
  }
}

/** Sack your manager (paying out the contract) and appoint another. */
export function appointManager(state: GameState, managerId: number, wage: number, years: number): string | null {
  const club = state.clubs[state.playerClubId];
  const m = state.managers[managerId];
  if (!m) return 'That manager is not available.';
  const refuse = managerRefuses(state, m);
  if (refuse) return refuse;
  if (wage < managerWageDemand(state, m)) return `${m.name} wants at least ${formatWage(state, managerWageDemand(state, m))}.`;
  const owner = Object.values(state.clubs).find((c) => c.managerId === managerId && c.id !== club.id);
  const fee = owner ? buyoutFee(m) : 0;
  const old = state.managers[club.managerId];
  const payout = sackPayout(old);
  // A free appointment (a caretaker replaced by a free agent) goes ahead even when you're overdrawn.
  if (fee + payout > 0 && club.finances.balance < fee + payout) {
    return payout ? `You need ${formatMoney(state, fee + payout)} for the buyout and to pay off ${old.name}.` : `You need ${formatMoney(state, fee)} for the buyout.`;
  }
  if (fee) addMoney(club, 'Manager payouts', -fee);
  if (payout) addMoney(club, 'Manager payouts', -payout);
  // The old manager joins the free pool (a caretaker just goes back to being the assistant);
  // a club that lost its manager promotes a new one.
  if (!isCaretaker(old)) state.freeManagers.push(old.id);
  if (owner) {
    const replacementId = state.freeManagers.find((id) => id !== old.id && id !== managerId);
    if (replacementId !== undefined) {
      owner.managerId = replacementId;
      state.freeManagers = state.freeManagers.filter((id) => id !== replacementId);
    }
  }
  state.freeManagers = state.freeManagers.filter((id) => id !== managerId);
  m.wage = wage;
  m.contractYears = years;
  club.managerId = managerId;
  state.managerRelation = 65;
  state.managerSince = state.season * 100 + state.week;
  state.news.unshift({
    id: state.nextId++, week: state.week, season: state.season, tone: 'good',
    title: `${m.name} is the new manager`,
    body: `${owner ? `Bought out from ${owner.name} for ${formatMoney(state, fee)}. ` : ''}${isCaretaker(old) ? `${old.name} steps back down to assistant.` : `${old.name} leaves with ${formatMoney(state, payout)}.`} ${m.style} style, ${m.formation}.`,
  });
  return null;
}

/** The managers you could go for: the free pool, then managers at other clubs. */
export function managerMarket(state: GameState): { manager: Manager; clubName?: string; refuses?: string }[] {
  const free = state.freeManagers
    .map((id) => ({ manager: state.managers[id], refuses: state.managers[id] ? managerRefuses(state, state.managers[id]) ?? undefined : undefined }))
    .filter((x) => x.manager);
  const employed = Object.values(state.clubs)
    .filter((c) => !c.isPlayer)
    .map((c) => ({ manager: state.managers[c.managerId], clubName: c.name }))
    .filter((x) => x.manager && !managerRefuses(state, x.manager))
    .sort((a, b) => b.manager.quality - a.manager.quality)
    .slice(0, 12);
  return [...free.sort((a, b) => b.manager.quality - a.manager.quality), ...employed];
}

/**
 * AI clubs sack managers who are struggling, and appoint from the free pool.
 * Called once a month.
 */
export function aiManagerChanges(state: GameState, rng: Rng, positionOf: (clubId: number) => { pos: number; size: number }): string[] {
  const lines: string[] = [];
  const ownGroup = new Set(state.groups.find((g) => g.clubIds.includes(state.playerClubId))?.clubIds ?? []);
  for (const club of Object.values(state.clubs)) {
    if (club.isPlayer) continue;
    const { pos, size } = positionOf(club.id);
    if (pos <= size - 3) continue;
    if (!rng.chance(0.12)) continue;
    const old = state.managers[club.managerId];
    const nextId = state.freeManagers.shift();
    if (nextId === undefined) break;
    state.freeManagers.push(old.id);
    club.managerId = nextId;
    // Only report changes in your own league, so the news isn't flooded.
    if (ownGroup.has(club.id)) lines.push(`${club.name} sack ${old.name} and appoint ${state.managers[nextId].name}.`);
  }
  return lines;
}

/**
 * Rarely, a bigger club poaches your manager. You get compensation and the
 * assistant steps up as caretaker. Called once a month.
 */
export function maybePoach(state: GameState, rng: Rng): string | null {
  const club = state.clubs[state.playerClubId];
  const m = state.managers[club.managerId];
  const tier = tierOf(state, club.id);
  if (tier === 1) return null;
  // Nobody poaches a manager in their first season at the club.
  if (state.managerSince !== undefined && state.season * 100 + state.week - state.managerSince < 100) return null;
  const overqualified = m.quality - levelQuality(state, tier);
  const chance = 0.01 + Math.max(0, overqualified) * 0.004 + (state.managerRelation < 40 ? 0.03 : 0) + (m.ambition >= 4 ? 0.01 : 0);
  if (!rng.chance(Math.min(0.08, chance))) return null;
  const buyers = state.groups.filter((g) => g.tier < tier).flatMap((g) => g.clubIds);
  if (!buyers.length) return null;
  const buyer = state.clubs[rng.pick(buyers)];
  const fee = buyoutFee(m);
  addMoney(club, 'Compensation', fee);
  const theirs = buyer.managerId;
  buyer.managerId = m.id;
  state.freeManagers.push(theirs);
  // The assistant takes over until you appoint someone.
  const caretakerId = state.nextId++;
  state.managers[caretakerId] = createManager(rng, caretakerId, state.nation, m.quality - 8, worldNames(state));
  state.managers[caretakerId].name += ' (caretaker)';
  state.managers[caretakerId].contractYears = 1;
  club.managerId = caretakerId;
  state.managerRelation = 60;
  return `${buyer.name} poach ${m.name} and pay ${formatMoney(state, fee)} in compensation. The assistant takes charge as caretaker. Find a new manager in the Club tab.`;
}

/** The manager's mood shifts with how you treat the wishlist and with results. */
export function adjustRelation(state: GameState, delta: number): void {
  state.managerRelation = Math.max(0, Math.min(100, state.managerRelation + delta));
}

export function relationText(r: number): string {
  if (r >= 75) return 'Loves working for you';
  if (r >= 55) return 'Happy';
  if (r >= 35) return 'Frustrated';
  return 'Close to walking out';
}

/** How much of the manager's quality shows up on match day. */
export function relationFactor(r: number): number {
  return 0.9 + 0.1 * (r / 100);
}
