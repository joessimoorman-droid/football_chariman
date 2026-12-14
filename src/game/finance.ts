import { FINANCE } from './config';
import { NATIONS } from './nations';
import type { Club, GameState, NationId } from './types';

export const TYPICAL_FANBASE = [0, 45_000, 18_000, 8_000, 3_500, 1_400];

export const INCOME_KEYS = ['Matchday tickets', 'Season tickets', 'Food and drink', 'Merchandise', 'Sponsors', 'TV money', 'VIP boxes', 'Prize money', 'Player sales', 'Compensation', 'Loans received', 'One-off income'] as const;
export const SPEND_KEYS = ['Player wages', 'Manager wage', 'Staff wages', 'Scouting', 'Club running costs', 'Stadium upkeep', 'Construction', 'Transfer fees', 'Signing fees', 'Manager payouts', 'Loan repayments', 'Interest', 'One-off costs'] as const;

export function defaultTicketPrice(tier: number): number {
  return FINANCE.ticketPrice[tier];
}

/** Expected crowd for a home match. */
export function expectedAttendance(home: Club, tier: number, opponentReputation: number, price: number, formPoints = 0.5, demand = 1): number {
  const ref = defaultTicketPrice(tier) * (0.75 + home.reputation / 200);
  const priceFactor = Math.max(0.15, Math.min(1.6, Math.pow(ref / Math.max(1, price), 1.3)));
  const mood = 0.3 + 0.55 * (home.fanMood / 100);
  const opp = 0.85 + opponentReputation / 300;
  const form = 0.9 + 0.2 * formPoints;
  const wanted = home.fanbase * mood * priceFactor * opp * form * demand + 150;
  return Math.round(Math.min(home.stadiumCapacity, wanted));
}

export function seasonTicketHolders(club: Club): number {
  return Math.round(Math.min(club.stadiumCapacity * 0.7, club.fanbase * FINANCE.seasonTicketUptake * (0.6 + club.fanMood / 100)));
}

export function seasonTicketPrice(club: Club, tier: number): number {
  return Math.round(defaultTicketPrice(tier) * FINANCE.seasonTicketShare * (0.8 + club.reputation / 250));
}

export function sponsorPerWeek(club: Club, tier: number, nation: NationId): number {
  const fans = Math.pow(club.fanbase / TYPICAL_FANBASE[tier], 0.35);
  return Math.round(FINANCE.sponsorPerWeek[tier] * NATIONS[nation].money * (0.6 + club.sponsorStrength * 0.08) * fans);
}

export function tvPerWeek(tier: number, nation: NationId): number {
  return Math.round(FINANCE.tvPerWeek[tier] * NATIONS[nation].money);
}

export function stadiumUpkeep(club: Club): number {
  return Math.round(club.stadiumCapacity * 0.12);
}

export function prizeMoney(tier: number, position: number, size: number, nation: NationId): number {
  const share = Math.max(0.1, 1 - ((position - 1) / Math.max(1, size - 1)) * 0.9);
  return Math.round(FINANCE.prizeTop[tier] * share * NATIONS[nation].money);
}

export function addMoney(club: Club, key: string, amount: number): void {
  club.finances.balance += amount;
  club.finances.season[key] = (club.finances.season[key] ?? 0) + amount;
  club.finances.lastWeek[key] = (club.finances.lastWeek[key] ?? 0) + amount;
}

export function formatMoney(state: GameState, n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  let s: string;
  if (state.settings.moneyStyle === 'full') s = Math.round(a).toLocaleString('en-GB');
  else if (a >= 1_000_000) s = (a / 1_000_000).toFixed(a >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, '') + 'm';
  else if (a >= 10_000) s = Math.round(a / 1000) + 'k';
  else if (a >= 1000) s = (a / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  else s = String(Math.round(a));
  return `${sign}${state.settings.currency}${s}`;
}

/** How many weeks of wages one displayed wage covers. */
export function wageMultiplier(state: GameState): number {
  return state.settings.wagePeriod === 'week' ? 1 : state.settings.wagePeriod === 'month' ? 52 / 12 : 52;
}

export function wageSuffix(state: GameState): string {
  return state.settings.wagePeriod === 'week' ? '/wk' : state.settings.wagePeriod === 'month' ? '/mo' : '/yr';
}

/** A weekly wage shown in the period picked in settings, e.g. €52k/yr. */
export function formatWage(state: GameState, weekly: number): string {
  return formatMoney(state, weekly * wageMultiplier(state)) + wageSuffix(state);
}
