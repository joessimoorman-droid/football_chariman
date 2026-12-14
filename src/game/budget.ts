// The chairman's weekly budget: what the club earns and spends in a normal
// week, each cost as a share of income, and which ones are out of line.

import { FINANCE } from './config';
import { playerClub, playerGroup, regularWeeklyMoney, squadOf } from './engine';
import { expectedAttendance, seasonTicketHolders } from './finance';
import { SLOTS } from './money';
import { vipIncomePerMatch } from './stadium';
import type { FinanceWeek, GameState } from './types';

export type Health = 'ok' | 'high' | 'over';

/**
 * Share of regular weekly income each regular cost can take before it is a
 * warning ("high") and before it is a problem ("over"). Club running costs are
 * set by the league level, so they have no limit.
 */
export const COST_GUIDE: Record<string, { high: number; over: number }> = {
  'Player wages': { high: 0.75, over: 0.9 },
  'Manager wage': { high: 0.06, over: 0.12 },
  'Staff wages': { high: 0.1, over: 0.2 },
  Scouting: { high: 0.08, over: 0.15 },
  'Stadium upkeep': { high: 0.12, over: 0.2 },
  'Loan repayments': { high: 0.1, over: 0.2 },
  Interest: { high: 0, over: 0 },
};

/** Where each regular cost comes from, and what lowers it. */
export const COST_HELP: Record<string, string> = {
  'Player wages': 'Sell or loan out players on big wages, or sign cheaper ones.',
  'Manager wage': 'Set when the manager signs. A cheaper manager costs less.',
  'Staff wages': 'Your scouts, physio, coaches and head of youth. Staff wages are the same at every level, so a full backroom is expensive low down the leagues.',
  Scouting: 'Every scouting assignment costs money each week. Abroad costs more than at home.',
  'Stadium upkeep': 'Grows with capacity, kiosks, the shop and VIP boxes.',
  'Club running costs': 'Set by the league you play in. Nothing to cut here.',
  'Loan repayments': 'Fixed until the loan is paid off.',
  Interest: 'You pay interest every week the balance is below zero.',
};

export interface BudgetLine {
  key: string;
  /** Money per week, positive for both income and costs. */
  perWeek: number;
  /** Share of regular weekly income. */
  share: number;
  health: Health;
  /** True when the figure is a guess because no home match has been played yet. */
  estimate?: boolean;
}

export interface WeeklyBudget {
  income: BudgetLine[];
  costs: BudgetLine[];
  incomeTotal: number;
  costTotal: number;
  net: number;
  health: Health;
  /** Wage bill of the middle club in your league, for comparison. */
  leagueWageBill: number;
  emptySponsorSlots: number;
}

function healthOf(key: string, share: number): Health {
  const g = COST_GUIDE[key];
  if (!g) return 'ok';
  if (key === 'Interest') return share > 0 ? 'over' : 'ok';
  return share > g.over ? 'over' : share > g.high ? 'high' : 'ok';
}

/** Matchday money per week, averaged over the whole season (home games come every other week). */
function matchdayPerWeek(state: GameState): { key: string; perWeek: number; estimate?: boolean }[] {
  const club = playerClub(state);
  const g = playerGroup(state);
  const home = g.fixtures.filter((f) => f.home === club.id);
  const played = home.filter((f) => f.played).length;
  const weeks = Math.max(1, state.seasonWeeks || 1);
  const keys = ['Matchday tickets', 'Food and drink', 'VIP boxes'];
  if (played > 0) {
    return keys.map((key) => ({ key, perWeek: Math.round((((club.finances.season[key] ?? 0) / played) * home.length) / weeks) }));
  }
  const price = club.finances.ticketPrice;
  const att = expectedAttendance(club, g.tier, club.reputation, price);
  const walkUp = Math.max(0, att - seasonTicketHolders(club));
  const perGame = [walkUp * price, att * FINANCE.foodPerFan, vipIncomePerMatch(club, state.stadium, state.nation)];
  return keys.map((key, i) => ({ key, perWeek: Math.round((perGame[i] * home.length) / weeks), estimate: true }));
}

export function weeklyBudget(state: GameState): WeeklyBudget {
  const club = playerClub(state);
  const g = playerGroup(state);
  const regular = regularWeeklyMoney(state);
  const weeks = Math.max(1, state.seasonWeeks || 1);

  const income: Omit<BudgetLine, 'share' | 'health'>[] = [
    ...matchdayPerWeek(state),
    { key: 'Season tickets', perWeek: Math.round((club.finances.season['Season tickets'] ?? 0) / weeks) },
    ...Object.entries(regular)
      .filter(([, v]) => v > 0)
      .map(([key, v]) => ({ key, perWeek: v })),
  ];
  const incomeTotal = income.reduce((s, l) => s + l.perWeek, 0);

  const costMap: Record<string, number> = Object.fromEntries(Object.entries(regular).filter(([, v]) => v < 0).map(([k, v]) => [k, -v]));
  const repay = state.loans.reduce((s, l) => s + l.weeklyPayment, 0);
  if (repay) costMap['Loan repayments'] = repay;
  if (club.finances.balance < 0) costMap.Interest = Math.round(-club.finances.balance * FINANCE.overdraftWeeklyRate);
  const costTotal = Object.values(costMap).reduce((a, b) => a + b, 0);
  const base = Math.max(1, incomeTotal);

  const costs: BudgetLine[] = Object.entries(costMap)
    .filter(([, v]) => v > 0)
    .map(([key, perWeek]) => ({ key, perWeek, share: perWeek / base, health: healthOf(key, perWeek / base) }))
    .sort((a, b) => b.perWeek - a.perWeek);

  const others = g.clubIds.filter((id) => id !== club.id).map((id) => squadOf(state, id).reduce((s, p) => s + p.wage, 0)).sort((a, b) => a - b);
  const leagueWageBill = others.length ? others[Math.floor(others.length / 2)] : 0;

  const net = incomeTotal - costTotal;
  return {
    income: income
      .filter((l) => l.perWeek > 0)
      .map((l) => ({ ...l, share: l.perWeek / base, health: 'ok' as Health }))
      .sort((a, b) => b.perWeek - a.perWeek),
    costs,
    incomeTotal,
    costTotal,
    net,
    health: costTotal > incomeTotal ? 'over' : costTotal > incomeTotal * 0.95 ? 'high' : 'ok',
    leagueWageBill,
    emptySponsorSlots: SLOTS.filter((s) => !state.sponsors.some((d) => d.slot === s)).length,
  };
}

// ---------- week by week ----------

/** The last `n` finished weeks, oldest first. */
export function recentWeeks(weeks: FinanceWeek[] | undefined, n: number): FinanceWeek[] {
  const all = [...(weeks ?? [])].sort((a, b) => a.season - b.season || a.week - b.week);
  return all.slice(-n);
}

/**
 * How a category moved lately: its average over the last 4 finished weeks
 * against its average over the season so far. Positive means bigger (more
 * income, or more spending).
 */
export function recentChange(weeks: FinanceWeek[] | undefined, season: number, key: string): number | null {
  const mine = (weeks ?? []).filter((w) => w.season === season).sort((a, b) => a.week - b.week);
  if (mine.length < 6) return null;
  const val = (w: FinanceWeek) => Math.abs(w.data[key] ?? 0);
  const recent = mine.slice(-4).reduce((s, w) => s + val(w), 0) / 4;
  const avg = mine.reduce((s, w) => s + val(w), 0) / mine.length;
  if (avg < 1) return null;
  return recent / avg - 1;
}
