import { roundNice } from './config';
import { addMoney, formatMoney, sponsorPerWeek } from './finance';
import type { Rng } from './rng';
import { stadiumValue } from './stadium';
import type { GameState, Loan, SponsorDeal, SponsorSlot } from './types';

// ---------- sponsors ----------

export const SLOTS: SponsorSlot[] = ['Main shirt', 'Kit supplier', 'Stadium name', 'Sleeve', 'Pitch-side boards'];
const SLOT_SHARE: Record<SponsorSlot, number> = { 'Main shirt': 0.4, 'Kit supplier': 0.2, 'Stadium name': 0.18, Sleeve: 0.12, 'Pitch-side boards': 0.1 };

const BRAND_A = ['Apex', 'Northwind', 'Bluebell', 'Granite', 'Lumen', 'Copperleaf', 'Harbor', 'Vantage', 'Orbit', 'Kestrel', 'Maple', 'Ironbridge', 'Solace', 'Brightwater', 'Redfern', 'Quill'];
const BRAND_B = ['Logistics', 'Bank', 'Motors', 'Foods', 'Energy', 'Telecom', 'Insurance', 'Brewing', 'Tech', 'Airlines', 'Construction', 'Bakeries', 'Pharma', 'Holidays'];
const KIT_BRANDS = ['Strikeform', 'Volta Sport', 'Kinetix', 'Arrowline', 'Fieldcraft', 'Pace & Co', 'Northpeak Athletic'];

function company(rng: Rng, slot: SponsorSlot): string {
  if (slot === 'Kit supplier') return rng.pick(KIT_BRANDS);
  return `${rng.pick(BRAND_A)} ${rng.pick(BRAND_B)}`;
}

function tierOf(state: GameState): number {
  return state.groups.find((g) => g.clubIds.includes(state.playerClubId))!.tier;
}

/**
 * Three offers for an empty slot: a short deal pays the most per week, a long
 * one locks money in for longer at a lower weekly rate, and some come with a
 * promotion bonus.
 */
export function makeOffers(state: GameState, rng: Rng, slot: SponsorSlot): SponsorDeal[] {
  const club = state.clubs[state.playerClubId];
  const base = sponsorPerWeek(club, tierOf(state), state.nation) * SLOT_SHARE[slot];
  const offers: SponsorDeal[] = [];
  const shapes: { seasons: number; rate: number }[] = [
    { seasons: 1, rate: 1.0 },
    { seasons: 2, rate: 0.92 },
    { seasons: 3, rate: 0.85 },
  ];
  for (const sh of shapes) {
    const bonus = rng.chance(0.4) ? 50 : undefined;
    offers.push({
      id: state.nextId++,
      slot,
      company: company(rng, slot),
      perWeek: roundNice(base * sh.rate * (bonus ? 0.9 : 1) * rng.range(0.9, 1.1)),
      seasons: sh.seasons,
      promotionBonusPct: bonus,
    });
  }
  return offers;
}

/** Fill offers for every empty slot that has none waiting. */
export function refreshSponsorOffers(state: GameState, rng: Rng): number {
  let added = 0;
  for (const slot of SLOTS) {
    if (state.sponsors.some((d) => d.slot === slot)) continue;
    if (state.sponsorOffers.some((d) => d.slot === slot)) continue;
    state.sponsorOffers.push(...makeOffers(state, rng, slot));
    added++;
  }
  return added;
}

export function acceptSponsor(state: GameState, offerId: number): void {
  const offer = state.sponsorOffers.find((o) => o.id === offerId);
  if (!offer) return;
  state.sponsors = state.sponsors.filter((d) => d.slot !== offer.slot);
  state.sponsors.push(offer);
  state.sponsorOffers = state.sponsorOffers.filter((o) => o.slot !== offer.slot);
  if (offer.slot === 'Stadium name') state.stadium.name = `${offer.company} Stadium`;
}

export function sponsorIncome(state: GameState): number {
  return state.sponsors.reduce((s, d) => s + d.perWeek, 0);
}

/** Season end: pay promotion bonuses, run deals down. */
export function sponsorSeasonEnd(state: GameState, promoted: boolean): string[] {
  const club = state.clubs[state.playerClubId];
  const lines: string[] = [];
  for (const d of state.sponsors) {
    if (promoted && d.promotionBonusPct) {
      const bonus = Math.round(d.perWeek * 44 * (d.promotionBonusPct / 100));
      addMoney(club, 'Sponsors', bonus);
      lines.push(`${d.company} pay a promotion bonus of ${formatMoney(state, bonus)}.`);
    }
  }
  return lines;
}

export function sponsorNewSeason(state: GameState): string[] {
  const ended: string[] = [];
  for (const d of state.sponsors) d.seasons--;
  for (const d of state.sponsors.filter((x) => x.seasons <= 0)) ended.push(`${d.company} (${d.slot})`);
  state.sponsors = state.sponsors.filter((d) => d.seasons > 0);
  if (!state.sponsors.some((d) => d.slot === 'Stadium name')) state.stadium.name = `${state.clubs[state.playerClubId].town} Park`;
  // Old offers are stale; new ones reflect the new tier.
  state.sponsorOffers = [];
  return ended;
}

// ---------- loans ----------

export const MAX_LOANS = 2;

export function loanLimit(state: GameState): number {
  const club = state.clubs[state.playerClubId];
  const owed = state.loans.reduce((s, l) => s + l.weeklyPayment * l.weeksLeft, 0);
  const limit = club.reputation * 6000 + stadiumValue(state.stadium, state.nation) * 0.5;
  return Math.max(0, roundNice(limit - owed));
}

export function loanRate(state: GameState): number {
  return Math.round((6 + (1 - state.boardTrust / 100) * 4) * 10) / 10;
}

export function loanTerms(state: GameState, amount: number, years: number): Loan {
  const rate = loanRate(state) / 100;
  const weeks = years * 52;
  const r = rate / 52;
  const weekly = (amount * r) / (1 - Math.pow(1 + r, -weeks));
  return { id: 0, principal: amount, weeklyPayment: Math.ceil(weekly), weeksLeft: weeks, ratePct: loanRate(state) };
}

export function takeLoan(state: GameState, amount: number, years: number): string | null {
  if (state.loans.length >= MAX_LOANS) return `The bank won't lend you more than ${MAX_LOANS} loans at once.`;
  if (amount <= 0) return 'Choose an amount.';
  if (amount > loanLimit(state)) return 'That is more than the bank will lend you.';
  const loan = { ...loanTerms(state, amount, years), id: state.nextId++ };
  state.loans.push(loan);
  addMoney(state.clubs[state.playerClubId], 'Loans received', amount);
  return null;
}

export function repayLoans(state: GameState): void {
  const club = state.clubs[state.playerClubId];
  let total = 0;
  for (const l of state.loans) {
    total += l.weeklyPayment;
    l.weeksLeft--;
  }
  if (total) addMoney(club, 'Loan repayments', -total);
  state.loans = state.loans.filter((l) => l.weeksLeft > 0);
}

export function payOffCost(l: Loan): number {
  // Paying early saves the interest still to come.
  const r = l.ratePct / 100 / 52;
  return Math.ceil((l.weeklyPayment * (1 - Math.pow(1 + r, -l.weeksLeft))) / r);
}

export function payOffLoan(state: GameState, loanId: number): string | null {
  const l = state.loans.find((x) => x.id === loanId);
  if (!l) return null;
  const cost = payOffCost(l);
  const club = state.clubs[state.playerClubId];
  if (club.finances.balance < cost) return "You don't have enough cash to pay it off.";
  addMoney(club, 'Loan repayments', -cost);
  state.loans = state.loans.filter((x) => x.id !== loanId);
  return null;
}
