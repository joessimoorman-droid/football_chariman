import { roundNice } from './config';
import { addMoney, formatMoney, sponsorPerWeek } from './finance';
import { computeTable, tierRule } from './league';
import { playingClubId } from './loanOut';
import type { Rng } from './rng';
import { stadiumValue } from './stadium';
import type { GameState, LeagueGroup, Loan, SponsorDeal, SponsorSlot, SponsorTarget, SponsorTargetKind, TableRow } from './types';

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

function myGroup(state: GameState): LeagueGroup {
  return state.groups.find((g) => g.clubIds.includes(state.playerClubId))!;
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Weeks of weekly sponsor money still to come this season. */
export function sponsorWeeksLeft(state: GameState): number {
  if (state.phase !== 'season') return 0;
  return Math.max(0, state.seasonWeeks - state.week);
}

/** The most a deal can still pay this season: the weekly money plus the bonus. */
export function maxPayout(state: GameState, d: SponsorDeal): number {
  return d.perWeek * sponsorWeeksLeft(state) + (d.bonus ?? 0);
}

type Difficulty = 0 | 1 | 2; // easy, medium, hard

/**
 * Each slot gets three offers that trade weekly money against a bonus for
 * hitting a season target: steady money with a small bonus, a middle deal, and
 * a gamble that pays little each week but a lot if the target is met.
 */
const SHAPES: { rate: number; bonus: [number, number, number]; difficulties: Difficulty[] }[] = [
  { rate: 1.0, bonus: [0.08, 0.15, 0.25], difficulties: [0, 1, 2] },
  { rate: 0.7, bonus: [0.45, 0.65, 0.9], difficulties: [0, 1] },
  { rate: 0.4, bonus: [0.9, 1.25, 1.8], difficulties: [1, 2] },
];

/** Squad strength estimate: best 11 ratings plus the manager, as for the board's objective. */
function powerRanking(state: GameState, g: LeagueGroup): number[] {
  const ratings = new Map<number, number[]>();
  for (const p of Object.values(state.players)) {
    if (p.academy && !p.loan) continue;
    const id = playingClubId(p);
    if (!g.clubIds.includes(id)) continue;
    const list = ratings.get(id);
    if (list) list.push(p.rating);
    else ratings.set(id, [p.rating]);
  }
  const power = (id: number) => {
    const best = (ratings.get(id) ?? []).sort((a, b) => b - a).slice(0, 11);
    const avg = best.reduce((a, b) => a + b, 0) / Math.max(1, best.length);
    return avg + (state.managers[state.clubs[id].managerId]?.quality ?? 0) * 0.3;
  };
  return [...g.clubIds].sort((a, b) => power(b) - power(a));
}

interface Outlook {
  g: LeagueGroup;
  n: number;
  /** Expected finishing place, from squad strength early on and the table later. */
  predicted: number;
  ranking: number[];
  row: TableRow;
  table: TableRow[];
  gamesLeft: number;
  /** League goals per club per game. */
  rate: number;
}

function outlook(state: GameState): Outlook {
  const g = myGroup(state);
  const n = g.clubIds.length;
  const ranking = powerRanking(state, g);
  const table = computeTable(g);
  const me = state.playerClubId;
  const row = table.find((r) => r.clubId === me)!;
  const total = g.fixtures.filter((f) => f.home === me || f.away === me).length;
  const w = Math.min(1, row.played / total);
  const byPower = ranking.indexOf(me) + 1;
  const byTable = table.findIndex((r) => r.clubId === me) + 1;
  const predicted = Math.max(1, Math.min(n, Math.round(byPower * (1 - w) + (row.played ? byTable : byPower) * w)));
  const played = table.reduce((s, r) => s + r.played, 0);
  const goals = table.reduce((s, r) => s + r.gf, 0);
  const rate = played >= n * 4 ? goals / played : 1.4;
  return { g, n, predicted, ranking, row, table, gamesLeft: Math.max(0, total - row.played), rate };
}

/** How far the club has got in this season's cup: the index of the round it is in, or the number of rounds once it has won. */
function cupReached(state: GameState): { reached: number; out: boolean } | null {
  const cup = state.cup;
  if (!cup || cup.season !== state.season) return null;
  const me = state.playerClubId;
  if (!cup.entrants.includes(me)) return null;
  let reached = cup.tiered ? Math.max(0, 5 - tierOf(state)) : 0;
  let out = false;
  cup.rounds.forEach((r, i) => {
    if (r.byes.includes(me)) reached = Math.max(reached, i + 1);
    const t = r.ties.find((x) => x.home === me || x.away === me);
    if (!t) return;
    reached = Math.max(reached, i);
    if (t.winner === me) reached = Math.max(reached, i + 1);
    else if (t.winner !== undefined) out = true;
  });
  return { reached, out };
}

function makeTarget(state: GameState, rng: Rng, o: Outlook, kind: SponsorTargetKind, d: Difficulty): SponsorTarget | null {
  const season = state.season;
  const tier = o.g.tier;
  const me = state.playerClubId;
  switch (kind) {
    case 'position': {
      const pos = d === 0 ? Math.min(o.n - 1, o.predicted + 3) : d === 1 ? o.predicted : Math.max(1, o.predicted - 3);
      if (pos < 1) return null;
      const label = pos === 1 ? 'Win the league' : `Finish ${ordinal(pos)} or higher`;
      return { kind, value: pos, label, season };
    }
    case 'promotion': {
      // Only clubs below the top tier can go up.
      if (tier <= 1) return null;
      const rule = tierRule(state.nation, tier);
      const places = rule.upDirect + (rule.playoff?.winners ?? 0) + (rule.vsUpper ? 1 : 0);
      if (places === 0 || d === 0) return null;
      // A promotion target is never the easy one.
      return { kind, value: 1, label: 'Win promotion', season };
    }
    case 'goalsFor': {
      if (o.gamesLeft < 6) return null;
      const f = 1 + 0.4 * ((o.n + 1) / 2 - o.predicted) / Math.max(1, (o.n - 1) / 2);
      const mult = [0.85, 1.0, 1.15][d];
      const value = o.row.gf + Math.max(1, Math.round(o.rate * f * o.gamesLeft * mult));
      return { kind, value, label: `Score ${value} league goals`, season };
    }
    case 'goalsAgainst': {
      if (o.gamesLeft < 6) return null;
      const f = 1 + 0.4 * ((o.n + 1) / 2 - o.predicted) / Math.max(1, (o.n - 1) / 2);
      const mult = [1.2, 1.0, 0.8][d];
      const value = o.row.ga + Math.max(1, Math.round(o.rate * (2 - f) * o.gamesLeft * mult));
      return { kind, value, label: `Concede ${value} league goals or fewer`, season };
    }
    case 'homeWin': {
      const open = o.g.fixtures.filter((x) => x.home === me && !x.played).map((x) => x.away);
      if (!open.length) return null;
      const myRank = o.ranking.indexOf(me);
      const rankOf = (id: number) => o.ranking.indexOf(id);
      const fits = open.filter((id) => (d === 0 ? rankOf(id) > myRank + 2 : d === 1 ? Math.abs(rankOf(id) - myRank) <= 2 : rankOf(id) < myRank && rankOf(id) <= 3));
      if (!fits.length) return null;
      const opp = rng.pick(fits);
      return { kind, value: opp, label: `Beat ${state.clubs[opp].name} at home`, season };
    }
    case 'cupRound': {
      const c = cupReached(state);
      const cup = state.cup;
      if (!c || c.out || !cup) return null;
      const rounds = cup.roundNames.length;
      if (c.reached >= rounds) return null;
      const value = Math.min(rounds, c.reached + 1 + d);
      if (d > 0 && value === c.reached + d) return null; // capped: the easier offer covers it
      const label = value === rounds ? `Win the ${cup.name}` : value === rounds - 1 ? `Reach the ${cup.name} final` : `Reach the ${cup.name} ${cup.roundNames[value].toLowerCase()}`;
      return { kind, value, label, season };
    }
  }
}

/** Whether a target is already met, can no longer be met, or is still open. Promotion and placings are open until the season is over. */
export function targetStatus(state: GameState, t: SponsorTarget): 'met' | 'missed' | 'open' {
  if (t.season !== state.season) return 'missed';
  const me = state.playerClubId;
  const g = myGroup(state);
  const row = computeTable(g).find((r) => r.clubId === me);
  switch (t.kind) {
    case 'goalsFor':
      return row && row.gf >= t.value ? 'met' : 'open';
    case 'goalsAgainst':
      return row && row.ga > t.value ? 'missed' : 'open';
    case 'homeWin': {
      const f = g.fixtures.find((x) => x.home === me && x.away === t.value);
      if (!f) return 'missed';
      if (!f.played) return 'open';
      return (f.homeGoals ?? 0) > (f.awayGoals ?? 0) ? 'met' : 'missed';
    }
    case 'cupRound': {
      const c = cupReached(state);
      if (!c) return 'missed';
      if (c.reached >= t.value) return 'met';
      return c.out ? 'missed' : 'open';
    }
    default:
      return 'open';
  }
}

/** A short line on how the club is doing against a target. */
export function targetProgress(state: GameState, t: SponsorTarget): string {
  const status = targetStatus(state, t);
  if (status === 'met') return 'Target met';
  if (status === 'missed') return 'Target missed';
  const me = state.playerClubId;
  const table = computeTable(myGroup(state));
  const row = table.find((r) => r.clubId === me);
  switch (t.kind) {
    case 'position':
    case 'promotion':
      return row?.played ? `Now ${ordinal(table.indexOf(row) + 1)}` : 'Season not started';
    case 'goalsFor':
      return `${row?.gf ?? 0} scored so far`;
    case 'goalsAgainst':
      return `${row?.ga ?? 0} conceded so far`;
    case 'homeWin':
      return 'Still to play';
    case 'cupRound': {
      const c = cupReached(state);
      const name = c && state.cup ? state.cup.roundNames[c.reached] : undefined;
      return name ? `In the ${name.toLowerCase()}` : 'Still in the cup';
    }
  }
}

const KINDS: SponsorTargetKind[] = ['position', 'promotion', 'goalsFor', 'goalsAgainst', 'homeWin', 'cupRound'];

/**
 * Three one-season offers for an empty slot. Each pays weekly money plus a
 * bonus if its target is met by the end of the season: the more of the money
 * rides on the target, the bigger the bonus.
 */
export function makeOffers(state: GameState, rng: Rng, slot: SponsorSlot): SponsorDeal[] {
  const club = state.clubs[state.playerClubId];
  const base = sponsorPerWeek(club, tierOf(state), state.nation) * SLOT_SHARE[slot];
  const weeks = Math.max(8, sponsorWeeksLeft(state));
  const o = outlook(state);
  const offers: SponsorDeal[] = [];
  const used = new Set<SponsorTargetKind>();
  for (const sh of SHAPES) {
    let target: SponsorTarget | null = null;
    let d: Difficulty = 0;
    for (let tries = 0; tries < 20 && !target; tries++) {
      const kind = rng.pick(KINDS.filter((k) => !used.has(k)));
      d = rng.pick(sh.difficulties);
      target = makeTarget(state, rng, o, kind, d);
    }
    // The league placing always works as a fallback.
    if (!target) target = makeTarget(state, rng, o, 'position', (d = sh.difficulties[0]))!;
    used.add(target.kind);
    const perWeek = roundNice(base * sh.rate * rng.range(0.92, 1.08));
    offers.push({
      id: state.nextId++,
      slot,
      company: company(rng, slot),
      perWeek,
      seasons: 1,
      target,
      // A single match is more of a coin toss than a season-long target.
      bonus: roundNice(base * weeks * sh.bonus[d] * (target.kind === 'homeWin' ? 0.7 : 1) * rng.range(0.92, 1.08)),
    });
  }
  return offers;
}

/** Fill offers for every empty slot that has none waiting. Offers whose target has been settled are replaced. */
export function refreshSponsorOffers(state: GameState, rng: Rng): number {
  if (state.phase !== 'season') return 0;
  state.sponsorOffers = state.sponsorOffers.filter((d) => !d.target || targetStatus(state, d.target) === 'open');
  const stale = new Set(SLOTS.filter((slot) => state.sponsorOffers.filter((d) => d.slot === slot).length < 3));
  state.sponsorOffers = state.sponsorOffers.filter((d) => !stale.has(d.slot));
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

/** What a deal from before season targets pays at season end, if anything. */
export function legacyBonus(d: SponsorDeal): number {
  return d.promotionBonusPct ? Math.round(d.perWeek * 44 * (d.promotionBonusPct / 100)) : 0;
}

/**
 * Season end, once the club's final place is known: pay bonuses for targets
 * met. Old multi-season deals pay their promotion bonus on promotion, or on
 * winning the top league where there is nowhere to go up to.
 */
export function sponsorSeasonEnd(state: GameState, promoted: boolean, champions: boolean): { text: string; met: boolean }[] {
  const club = state.clubs[state.playerClubId];
  const lines: { text: string; met: boolean }[] = [];
  const g = myGroup(state);
  const table = computeTable(g);
  const position = table.findIndex((r) => r.clubId === state.playerClubId) + 1;
  for (const d of state.sponsors) {
    if (d.target) {
      if (d.target.season !== state.season || d.outcome || !d.bonus) continue;
      const t = d.target;
      const status = targetStatus(state, t);
      const met =
        t.kind === 'position' ? position <= t.value
        : t.kind === 'promotion' ? promoted
        : t.kind === 'goalsAgainst' ? status !== 'missed'
        : status === 'met';
      if (met) {
        addMoney(club, 'Sponsors', d.bonus);
        lines.push({ text: `${d.company} pay a bonus of ${formatMoney(state, d.bonus)}: target met (${t.label.toLowerCase()}).`, met });
      } else {
        lines.push({ text: `${d.company}'s target was missed (${t.label.toLowerCase()}). No bonus of ${formatMoney(state, d.bonus)}.`, met });
      }
      d.outcome = met ? 'met' : 'missed';
      continue;
    }
    if (d.promotionBonusPct && (promoted || (g.tier === 1 && champions))) {
      const bonus = legacyBonus(d);
      addMoney(club, 'Sponsors', bonus);
      lines.push({ text: `${d.company} pay a ${promoted ? 'promotion' : 'title'} bonus of ${formatMoney(state, bonus)}.`, met: true });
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

/** Saves from before season targets: offers without one are replaced; signed deals run on as they were. */
export function migrateSponsors(state: GameState, rng: Rng): void {
  if (!state.sponsorOffers?.some((o) => !o.target)) return;
  state.sponsorOffers = [];
  refreshSponsorOffers(state, rng);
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
