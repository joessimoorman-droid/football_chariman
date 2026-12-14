// Loaning your own players out to other clubs so they get playing time.
// (Bank loans live in money.ts; this file is only about players.)
//
// A loaned player still belongs to the player club: his clubId does not change.
// He simply plays for the host club. For a host inside the simulated leagues he
// is part of their squad on match day (see squadIndex), so his playing time
// comes from the real matches. A non-league host is off-screen, so his matches
// there are rolled each week. Either way recentStarts goes up, and that is what
// speeds up development in monthlyDevelopment.

import { SQUAD, TIER_QUALITY } from './config';
import { PRESEASON_WEEKS } from './league';
import { NATIONS } from './nations';
import { fullName } from './players';
import { noteStint } from './playerHistory';
import { FORMATIONS, lineOf } from './positions';
import { Rng } from './rng';
import type { GameState, MatchResult, NewsItem, Player, PlayerLoan } from './types';
import { SUMMER_WINDOW_WEEKS, windowOpen } from './transfers';

/** Tier number used for the off-screen non-league sides. */
export const NON_LEAGUE_TIER = 6;
/** Training ground level of a non-league side. */
export const NON_LEAGUE_TRAINING = 3;

export type LoanRole = 'Starter' | 'Rotation' | 'Squad player' | 'Bench';

export interface LoanOffer {
  clubId: number;
  clubName: string;
  leagueName: string;
  tier: number;
  role: LoanRole;
  /** Share of the wage the host pays, 0-100. */
  hostWagePct: number;
  training: number;
  /** Non-league only. */
  playShare?: number;
}

export interface LoanLength {
  id: 'half' | 'full' | 'rest';
  label: string;
  endsAt: number;
}

/** The club a player turns out for this week: the host club while on loan. */
export function playingClubId(p: Player): number {
  return p.loan ? p.loan.clubId : p.clubId;
}

export function isOnLoan(p: Player): boolean {
  return !!p.loan;
}

/** Your players who are out on loan. */
export function loanedOut(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === state.playerClubId && p.loan);
}

export function nowKey(state: GameState): number {
  return state.season * 100 + state.week;
}

function leagueWeeksOf(state: GameState): number {
  return state.seasonWeeks - PRESEASON_WEEKS;
}

/** The lengths you can pick right now: whole or half a season, or what is left of it. */
export function loanLengths(state: GameState): LoanLength[] {
  const half = Math.ceil(leagueWeeksOf(state) / 2);
  if (state.phase === 'seasonEnd') {
    const base = (state.season + 1) * 100;
    return [
      { id: 'half', label: 'Half a season', endsAt: base + PRESEASON_WEEKS + half },
      { id: 'full', label: 'Full season', endsAt: base + state.seasonWeeks },
    ];
  }
  const seasonEnd = state.season * 100 + state.seasonWeeks;
  if (state.week < SUMMER_WINDOW_WEEKS) {
    return [
      { id: 'half', label: 'Half a season', endsAt: Math.min(seasonEnd, state.season * 100 + Math.max(state.week, PRESEASON_WEEKS) + half) },
      { id: 'full', label: 'Full season', endsAt: seasonEnd },
    ];
  }
  return [{ id: 'rest', label: 'Rest of the season', endsAt: seasonEnd }];
}

/** Weeks left of a loan, counting summer as no weeks. */
export function weeksLeft(state: GameState, loan: PlayerLoan): number {
  const s = Math.floor(loan.endsAt / 100);
  const w = loan.endsAt % 100;
  if (state.phase === 'seasonEnd') return (s - state.season - 1) * state.seasonWeeks + w;
  return (s - state.season) * state.seasonWeeks + (w - state.week);
}

export function returnText(state: GameState, loan: PlayerLoan): string {
  const w = loan.endsAt % 100;
  const s = Math.floor(loan.endsAt / 100);
  const thisSeason = state.phase === 'seasonEnd' ? state.season + 1 : state.season;
  if (w >= state.seasonWeeks) return s === thisSeason ? 'Back at the end of the season' : 'Back at the end of next season';
  const n = weeksLeft(state, loan);
  return n <= 1 ? 'Back next week' : `Back in ${n} weeks`;
}

/** Why this player cannot go out on loan right now, or null. */
export function cannotLoan(state: GameState, p: Player): string | null {
  if (p.clubId !== state.playerClubId) return 'Only your own players can be loaned out.';
  if (p.loan) return `${p.lastName} is already out on loan.`;
  if (!windowOpen(state)) return 'Loans can only be agreed while the transfer window is open.';
  if (p.injuryWeeks > 0) return `No club will take ${p.lastName} on loan while he is injured.`;
  if (!p.academy) {
    const firstTeam = Object.values(state.players).filter((x) => x.clubId === state.playerClubId && !x.academy && !x.loan).length;
    if (firstTeam - 1 < SQUAD.minSize) return `You need at least ${SQUAD.minSize} players left in the first team.`;
  }
  return null;
}

function hostSquad(state: GameState, clubId: number): Player[] {
  return Object.values(state.players).filter((x) => playingClubId(x) === clubId && (!x.academy || x.loan));
}

/** How much a host club would play him: compares him with their players in the same line. */
export function roleAt(state: GameState, p: Player, clubId: number): LoanRole {
  const club = state.clubs[clubId];
  const formation = FORMATIONS[state.managers[club.managerId].formation];
  const line = lineOf(p.positions[0]);
  const slots = formation.filter((s) => lineOf(s) === line).length;
  const better = hostSquad(state, clubId).filter((x) => x.id !== p.id && lineOf(x.positions[0]) === line && x.rating > p.rating).length;
  if (better < slots) return 'Starter';
  if (better < slots + 1) return 'Rotation';
  if (better < slots + 3) return 'Squad player';
  return 'Bench';
}

const ROLE_SHARE: Record<LoanRole, number> = { Starter: 0.85, Rotation: 0.5, 'Squad player': 0.2, Bench: 0.05 };

function nonLeagueLevel(state: GameState): number {
  return TIER_QUALITY[5] + NATIONS[state.nation].strength - 8;
}

function roundTo25(n: number): number {
  return Math.max(25, Math.min(100, Math.round(n / 25) * 25));
}

const NON_LEAGUE_SUFFIXES = ['Corinthians', 'Wanderers', 'Athletic', 'Rovers', 'Albion', 'Swifts', 'Sports', 'Villa'];

/**
 * Clubs willing to take the player now. Up to four clubs from the leagues where
 * he would get games, highest level first, plus a non-league side that always
 * says yes. The list is stable within a week.
 */
export function loanOffers(state: GameState, p: Player): LoanOffer[] {
  const rng = new Rng((p.id * 7919 + state.season * 131 + state.week * 17) >>> 0 || 1);
  const groupOf = new Map<number, { name: string; tier: number }>();
  for (const g of state.groups) for (const id of g.clubIds) groupOf.set(id, { name: g.name, tier: g.tier });
  const candidates: (LoanOffer & { score: number })[] = [];
  for (const club of Object.values(state.clubs)) {
    if (club.isPlayer) continue;
    const grp = groupOf.get(club.id);
    if (!grp) continue;
    const role = roleAt(state, p, club.id);
    if (role !== 'Starter' && role !== 'Rotation') continue;
    const xi = hostSquad(state, club.id).map((x) => x.rating).sort((a, b) => b - a).slice(0, 11);
    const avg = xi.reduce((a, b) => a + b, 0) / Math.max(1, xi.length);
    const hostWagePct = p.academy ? 100 : roundTo25(50 + (p.rating - avg) * 8 + (role === 'Starter' ? 10 : -10));
    candidates.push({
      clubId: club.id, clubName: club.name, leagueName: grp.name, tier: grp.tier, role, hostWagePct, training: club.trainingGround,
      score: ROLE_SHARE[role] * 10 + (NON_LEAGUE_TIER - grp.tier) * 2 + rng.next() * 4,
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const offers: LoanOffer[] = candidates.slice(0, 4).map(({ score: _score, ...o }) => o);
  offers.sort((a, b) => a.tier - b.tier || b.hostWagePct - a.hostWagePct);

  const names = new Set(Object.values(state.clubs).map((c) => c.name));
  const towns = Object.values(state.clubs).map((c) => c.town);
  let name = '';
  for (let i = 0; i < 20 && (!name || names.has(name)); i++) name = `${rng.pick(towns)} ${rng.pick(NON_LEAGUE_SUFFIXES)}`;
  const gap = p.rating - nonLeagueLevel(state);
  const playShare = Math.max(0.15, Math.min(0.9, 0.6 + gap * 0.05));
  offers.push({
    clubId: 0,
    clubName: name,
    leagueName: 'Non-league',
    tier: NON_LEAGUE_TIER,
    role: playShare >= 0.7 ? 'Starter' : playShare >= 0.4 ? 'Rotation' : 'Squad player',
    hostWagePct: p.academy ? 100 : roundTo25(25 + gap * 3),
    training: NON_LEAGUE_TRAINING,
    playShare,
  });
  return offers;
}

function addNews(state: GameState, title: string, body: string, tone: NewsItem['tone'] = 'neutral'): void {
  state.news.unshift({ id: state.nextId++, week: state.week, season: state.season, title, body, tone });
  state.news = state.news.slice(0, 60);
}

/** Send a player out on loan to the club behind an offer. */
export function loanOut(state: GameState, playerId: number, offer: LoanOffer, length: LoanLength): string | null {
  const p = state.players[playerId];
  if (!p) return 'That player has gone.';
  const err = cannotLoan(state, p);
  if (err) return err;
  if (offer.clubId > 0 && !state.clubs[offer.clubId]) return 'That club is no longer interested.';
  p.loan = {
    clubId: offer.clubId,
    clubName: offer.clubName,
    tier: offer.tier,
    endsAt: length.endsAt,
    hostWagePct: offer.hostWagePct,
    startRating: p.rating,
    startSeason: state.season,
    startWeek: state.week,
    apps: 0,
    goals: 0,
    playShare: offer.playShare,
  };
  p.listed = false;
  state.incomingBids = state.incomingBids.filter((b) => b.playerId !== p.id);
  if (offer.role === 'Starter') p.morale = Math.min(100, p.morale + 6);
  addNews(state, `${fullName(p)} goes out on loan`, `${p.lastName} joins ${offer.clubName} (${offer.leagueName}) for ${length.label.toLowerCase()}. They pay ${offer.hostWagePct}% of his wages. Follow his progress under Squad → Loans.`, 'neutral');
  return null;
}

function loanSummary(p: Player, loan: PlayerLoan): string {
  const change = Math.round(p.rating) - Math.round(loan.startRating);
  const growth = change > 0 ? `improved from ${Math.round(loan.startRating)} to ${Math.round(p.rating)}` : change < 0 ? `dropped from ${Math.round(loan.startRating)} to ${Math.round(p.rating)}` : `stayed at ${Math.round(p.rating)}`;
  return `${loan.apps} appearance${loan.apps === 1 ? '' : 's'}, ${loan.goals} goal${loan.goals === 1 ? '' : 's'}, and he ${growth}.`;
}

/** Bring a player back, at the end of the loan or early. */
export function endLoan(state: GameState, playerId: number, recalled = false): void {
  const p = state.players[playerId];
  if (!p?.loan) return;
  const loan = p.loan;
  p.loan = undefined;
  if (p.clubId !== state.playerClubId) return;
  const where = p.academy ? 'the academy' : 'the squad';
  addNews(
    state,
    recalled ? `${fullName(p)} recalled from loan` : `${fullName(p)} back from loan`,
    `${p.lastName} returns to ${where} from ${loan.clubName}: ${loanSummary(p, loan)}`,
    Math.round(p.rating) > Math.round(loan.startRating) ? 'good' : 'neutral',
  );
}

/** Loans that have run their course come home. Call after the week moves on. */
export function returnFinishedLoans(state: GameState): void {
  const now = nowKey(state);
  for (const p of loanedOut(state)) if (p.loan!.endsAt <= now) endLoan(state, p.id);
}

/** Count appearances and goals for loanees who played in a simulated match. */
export function trackLoanMatch(state: GameState, result: MatchResult): void {
  for (const e of [...result.homeLineup, ...result.awayLineup]) {
    const p = state.players[e.playerId];
    if (p?.loan && p.loan.clubId > 0) p.loan.apps++;
  }
  for (const ev of result.events) {
    if (ev.type !== 'goal') continue;
    const p = state.players[ev.playerId];
    if (p?.loan && p.loan.clubId > 0) p.loan.goals++;
  }
}

const GOAL_CHANCE = { GK: 0, DEF: 0.05, MID: 0.14, ATT: 0.35 };

/** Off-screen non-league matches: one a week during the league season. */
export function nonLeagueWeek(state: GameState, rng: Rng): void {
  if (state.phase !== 'season' || state.week < PRESEASON_WEEKS) return;
  for (const p of loanedOut(state)) {
    const loan = p.loan!;
    if (loan.clubId !== 0 || p.injuryWeeks > 0) continue;
    if (!rng.chance(loan.playShare ?? 0.5)) continue;
    noteStint(state, p);
    loan.apps++;
    p.seasonApps++;
    p.recentStarts += 1;
    p.seasonRatingSum += Math.max(4, Math.min(9.5, 6.6 + rng.normal() * 0.7));
    p.fitness = Math.max(30, p.fitness - SQUAD.fitnessCost);
    if (rng.chance(GOAL_CHANCE[lineOf(p.positions[0])])) {
      loan.goals++;
      p.seasonGoals++;
    }
    if (rng.chance(0.012)) p.injuryWeeks = rng.weighted([2, 3, 4, 6], [4, 3, 2, 1]);
  }
}

/** Training ground the player trains at this month. */
export function trainingFor(state: GameState, p: Player): number {
  if (p.loan) return p.loan.clubId > 0 ? (state.clubs[p.loan.clubId]?.trainingGround ?? 5) : NON_LEAGUE_TRAINING;
  return p.academy ? (state.clubs[p.clubId]?.academy ?? 5) : (state.clubs[p.clubId]?.trainingGround ?? 5);
}

/** Your share of loanees' wages this week (first-team players only; academy wages are not paid weekly). */
export function loanWageBill(state: GameState): number {
  return loanedOut(state)
    .filter((p) => !p.academy)
    .reduce((s, p) => s + Math.round((p.wage * (100 - p.loan!.hostWagePct)) / 100), 0);
}

/** 0-1: how match-sharp a player is, which is what speeds up development. */
export function matchSharpness(p: Player): number {
  return Math.min(1, p.recentStarts / 2.5);
}
