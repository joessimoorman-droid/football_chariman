import { FANS, FINANCE, SQUAD, TIER_QUALITY, wageFor } from './config';
import {
  addMoney, closeSeason, closeWeek, defaultTicketPrice, foldSummerIntoLastSeason, formatMoney, expectedAttendance, prizeMoney, seasonTicketHolders, seasonTicketPrice, tvPerWeek,
  formatWage,
} from './finance';
import { computeTable, makeFixtures, PRESEASON_WEEKS, tierRule } from './league';
import { checkAchievements, noteMatch, noteResignRefused } from './achievements';
import { recordMatch, recordSeasonEnd, recordSeasonRollover } from './career';
import { applyMatchToPlayers, prepareSide, simulateMatch, type Side } from './match';
import { leagueWeeks, NATIONS, promotedCount } from './nations';
import { migrateNames } from './nameMigration';
import { closeSeasonHistory, noteStints } from './playerHistory';
import { aiIntakeSize, aiYouthPlayer } from './academy';
import { aiSummerTransfers, aiTransferWeek, signFreeAgentFor, transferNewsLine } from './aiTransfers';
import { worldNames } from './nameRegistry';
import { fullName, monthlyDevelopment, setExpectations, SQUAD_TEMPLATE } from './players';
import { lineOf, migratePositions } from './positions';
import { Rng } from './rng';
import type {
  Club, Fixture, GameState, LeagueGroup, MatchResult, NewsItem, ObjectiveLevel, Player, Playoffs, Position, TableRow,
} from './types';
import { createManager, initTransferSystems } from './worldgen';
import { scoutingWeek, regionCost, topUpPools } from './scouting';
import { coachFactor, physioFactor, refreshStaffMarket } from './staff';
import { movedThisSeason, transferSeason, askingPrice, EMBARGO_AFTER_WEEKS, SUMMER_WINDOW_WEEKS, windowStatus, refreshTransferList, generateBids, levelQuality, managerWishlist, playerValue, windowOpen } from './transfers';
import { lastWindowWeek } from './deadline';
import { bondsOf, dressingRoomOf, dressingRoomWeek } from './dressingRoom';
import { academyLeaverWarning, academySeasonStart, intakeWeek, youthIntake } from './academy';
import {
  anyClub, continentalMatchNow, continentalRunning, cupSeasonNotes, finishContinental, migrateCups, playContinentalUpTo, playContinentalWeek, playCupTies, setupCups,
  startContinental, CONTINENTAL_STEPS, type CupMatch,
} from './cups';
import { continentalStepWeek, OFFSEASON_WEEKS, offseasonOver, offWeek } from './offseason';
import { inPlayoffs, playoffMatchesFor, playoffNotesFor, playoffsDone, playPlayoffWeek, startPlayoffs, stillInPlayoffs } from './playoffs';
import { endLoan, loanWageBill, nonLeagueWeek, playingClubId, returnFinishedLoans, trackLoanMatch, trainingFor } from './loanOut';
import {
  adjustRelation, aiManagerChanges, maybePoach, relationFactor, topUpFreeManagers,
} from './managers';
import { migrateSponsors, refreshSponsorOffers, repayLoans, sponsorIncome, sponsorNewSeason, sponsorSeasonEnd } from './money';
import { effectMultiplier, eventsOf, eventsWeek } from './events';
import { pushAlert } from './alerts';
import {
  allStandsClosed, demandMultiplier, foodPerFanMultiplier, pitchHomeBonus, pitchInjuryFactor, shopMultiplier, stadiumFor,
  stadiumCapacity, stadiumUpkeepFor, tickProjects, ticketMultiplier, vipIncomePerMatch,
} from './stadium';

// ---------- lookups ----------

export function squadIndex(state: GameState): Map<number, Player[]> {
  const idx = new Map<number, Player[]>();
  for (const p of Object.values(state.players)) {
    // Loanees play for the host club, academy youngsters included.
    if (p.academy && !p.loan) continue;
    const clubId = playingClubId(p);
    if (clubId === 0) continue;
    const list = idx.get(clubId);
    if (list) list.push(p);
    else idx.set(clubId, [p]);
  }
  return idx;
}

export function squadOf(state: GameState, clubId: number): Player[] {
  return Object.values(state.players).filter((p) => playingClubId(p) === clubId && (!p.academy || !!p.loan));
}

export function groupOf(state: GameState, clubId: number): LeagueGroup {
  const g = state.groups.find((x) => x.clubIds.includes(clubId));
  if (!g) throw new Error(`club ${clubId} has no league`);
  return g;
}

export function playerClub(state: GameState): Club {
  return state.clubs[state.playerClubId];
}

export function playerGroup(state: GameState): LeagueGroup {
  return groupOf(state, state.playerClubId);
}

export function clubNames(state: GameState): Record<number, string> {
  return Object.fromEntries(Object.values(state.clubs).map((c) => [c.id, c.name]));
}

export function nextPlayerFixture(state: GameState): Fixture | undefined {
  const g = playerGroup(state);
  return g.fixtures
    .filter((f) => !f.played && (f.home === state.playerClubId || f.away === state.playerClubId))
    .sort((a, b) => a.week - b.week)[0];
}

export function playerFixtureThisWeek(state: GameState): Fixture | undefined {
  const f = nextPlayerFixture(state);
  return f && f.week === state.week ? f : undefined;
}

export function sideFor(state: GameState, clubId: number, squad?: Player[]): Side {
  const club = state.clubs[clubId];
  let manager = state.managers[club.managerId];
  // How the manager gets on with you shows on match day.
  if (club.isPlayer) manager = { ...manager, quality: manager.quality * relationFactor(state.managerRelation) };
  return prepareSide(club, manager, squad ?? squadOf(state, clubId), club.isPlayer ? bondsOf(state) : undefined);
}

export function addNews(state: GameState, title: string, body: string, tone: NewsItem['tone'] = 'neutral'): void {
  state.news.unshift({ id: state.nextId++, week: state.week, season: state.season, title, body, tone });
  state.news = state.news.slice(0, 60);
}

export { formatMoney, formatWage };


// ---------- objectives ----------

export const OBJECTIVE_LABELS = ['Avoid relegation', 'Mid-table finish', 'Reach the playoffs', 'Finish in the top 4', 'Win promotion'];

export function objectiveLabel(state: GameState, level: ObjectiveLevel, tier = playerGroup(state).tier): string {
  const rule = tierRule(state.nation, tier);
  if (level === 4 && tier === 1) return 'Win the league';
  if (level === 2 && !rule.playoff) return 'Finish in the top 6';
  if (level === 0 && rule.down === 0) return 'Build for the future';
  return OBJECTIVE_LABELS[level];
}

/** Squad strength estimate used for predictions: best 11 ratings plus the manager. */
function clubPower(state: GameState, clubId: number, idx: Map<number, Player[]>): number {
  const squad = (idx.get(clubId) ?? []).map((p) => p.rating).sort((a, b) => b - a).slice(0, 11);
  const avg = squad.reduce((a, b) => a + b, 0) / Math.max(1, squad.length);
  return avg + state.managers[state.clubs[clubId].managerId].quality * 0.3;
}

function levelForPosition(state: GameState, tier: number, groupSize: number, position: number): ObjectiveLevel {
  const rule = tierRule(state.nation, tier);
  if (tier === 1 ? position === 1 : position <= rule.upDirect) return 4;
  if (position <= 4) return 3;
  if (rule.playoff ? position <= rule.playoff.to : position <= 6) return 2;
  if (position <= Math.ceil(groupSize / 2)) return 1;
  return 0;
}

function setObjective(state: GameState, idx: Map<number, Player[]>): void {
  const g = playerGroup(state);
  const ranked = [...g.clubIds].sort((a, b) => clubPower(state, b, idx) - clubPower(state, a, idx));
  const predicted = ranked.indexOf(state.playerClubId) + 1;
  let level = levelForPosition(state, g.tier, g.clubIds.length, predicted);
  // Ambition follows last season: the board never asks for more than one step up.
  const last = state.lastSeasonSummary;
  if (last && last.objectiveMet && last.outcome === 'stayed') level = Math.max(level, Math.min(4, state.objective)) as ObjectiveLevel;
  state.objective = level;
}

// ---------- season start ----------

export function startSeason(state: GameState): void {
  const rng = new Rng(state.rngState);
  const weekBefore = state.week;
  if (state.freeManagers.length === 0) topUpFreeManagers(state, rng);
  if (!Object.values(state.players).some((p) => p.listed)) refreshTransferList(state, rng, true);
  const L = leagueWeeks(state.nation);
  state.seasonWeeks = PRESEASON_WEEKS + L;
  state.week = 0;
  state.phase = 'season';
  const newId = () => state.nextId++;
  for (const g of state.groups) g.fixtures = makeFixtures(rng, g.clubIds, L, newId, tierRule(state.nation, g.tier).meet);
  for (const p of Object.values(state.players)) p.seasonStartRating = p.rating;

  const idx = squadIndex(state);
  setObjective(state, idx);
  setupCups(state, rng);
  // Sponsor targets need this season's fixtures and cup draw.
  refreshSponsorOffers(state, rng);

  // Season tickets are paid up front.
  const club = playerClub(state);
  const g = playerGroup(state);
  // The last week of the old season, plus the summer break, is filed with the old season.
  closeWeek(club, state.season - 1, weekBefore);
  foldSummerIntoLastSeason(club, state.season - 1);
  club.finances.season = {};
  club.finances.lastWeek = {};
  const holders = seasonTicketHolders(club);
  const homeGames = g.fixtures.filter((f) => f.home === club.id).length;
  const stRevenue = holders * seasonTicketPrice(club, g.tier) * homeGames;
  addMoney(club, 'Season tickets', stRevenue);
  if (!club.finances.ticketPrice) club.finances.ticketPrice = defaultTicketPrice(g.tier);

  addNews(
    state,
    `Season ${state.season}/${String(state.season + 1).slice(2)} begins`,
    `${club.name} start in the ${g.name}. The board's target: ${objectiveLabel(state, state.objective)}. ` +
      `${holders.toLocaleString()} fans bought season tickets, bringing in ${formatMoney(state, stRevenue)}.`,
    'neutral',
  );
  state.rngState = rng.state;
}

// ---------- the weekly loop ----------

export interface WeekReport {
  playerMatch: MatchResult | null;
  groupResults: MatchResult[];
}

/** Play every fixture due this week, run the finances and move to next week. */
export function playWeek(state: GameState): WeekReport {
  const rng = new Rng(state.rngState);
  const idx = squadIndex(state);
  const club = playerClub(state);
  const pGroup = playerGroup(state);
  if (state.midweekPlayed !== state.season * 100 + state.week) closeWeek(club, state.season, state.week);
  const wasOpen = windowOpen(state);
  // The window shuts at the end of this week: no new bids that could never be answered.
  const shutting = lastWindowWeek(state);
  const bidsBefore = new Set(state.incomingBids.map((b) => b.id));
  const managerBefore = club.managerId;
  state.midweekPlayed = undefined;
  // Cup ties come first, midweek. Normally the home screen has already played them.
  playCupTies(state, rng, idx);

  let playerMatch: MatchResult | null = null;
  const groupResults: MatchResult[] = [];

  for (const g of state.groups) {
    const table = computeTable(g);
    const formOf = (id: number) => {
      const row = table.find((r) => r.clubId === id);
      if (!row || row.form.length === 0) return 0.5;
      return row.form.reduce((s, f) => s + (f === 'W' ? 1 : f === 'D' ? 0.4 : 0), 0) / row.form.length;
    };
    for (const f of g.fixtures) {
      if (f.played || f.week !== state.week) continue;
      const homeClub = state.clubs[f.home];
      const awayClub = state.clubs[f.away];
      const homeSquad = idx.get(f.home) ?? [];
      const awaySquad = idx.get(f.away) ?? [];
      const price = homeClub.isPlayer ? homeClub.finances.ticketPrice : defaultTicketPrice(g.tier);
      const groundClosed = homeClub.isPlayer && allStandsClosed(state.stadium);
      let attendance = expectedAttendance(homeClub, g.tier, awayClub.reputation, price, formOf(f.home), homeClub.isPlayer ? demandMultiplier(state.stadium) * effectMultiplier(state, 'demand') : 1);
      if (groundClosed) attendance = Math.round(expectedAttendance(awayClub, g.tier, homeClub.reputation, defaultTicketPrice(g.tier), 0.5));
      const result = simulateMatch(rng, state.players, sideFor(state, f.home, homeSquad), sideFor(state, f.away, awaySquad), {
        fixtureId: f.id,
        groupId: g.id,
        week: state.week,
        attendance,
        neutral: groundClosed,
        homeExtra: homeClub.isPlayer ? pitchHomeBonus(state.stadium) : 0,
      });
      noteStints(state, [...homeSquad, ...awaySquad]);
      applyMatchToPlayers(rng, result, state.players, homeSquad, awaySquad);
      trackLoanMatch(state, result);
      if (homeClub.isPlayer || awayClub.isPlayer) {
        // The physio shortens new injuries (the +1 covers this week's tick).
        for (const e of result.events) {
          const p = state.players[e.playerId];
          const pitch = homeClub.isPlayer ? pitchInjuryFactor(state.stadium) : 1;
          if (e.type === 'injury' && p.clubId === club.id && !p.loan) p.injuryWeeks = Math.max(1, Math.round((p.injuryWeeks - 1) * physioFactor(state) * pitch)) + 1;
        }
      }
      f.played = true;
      f.homeGoals = result.homeGoals;
      f.awayGoals = result.awayGoals;
      const homeFans = homeClub.fanbase;
      updateClubAfterMatch(homeClub, result.homeGoals, result.awayGoals, awayClub.fanbase);
      updateClubAfterMatch(awayClub, result.awayGoals, result.homeGoals, homeFans);

      if (homeClub.isPlayer && groundClosed) {
        // Played at the opponent's ground: half of what a home match would bring.
        const usual = expectedAttendance(homeClub, g.tier, awayClub.reputation, price, formOf(f.home));
        addMoney(homeClub, 'Matchday tickets', Math.round(usual * price * 0.5));
        addNews(state, 'Home match moved', `With every stand closed for building work, the match against ${awayClub.shortName} was played at their ground. You received half the usual takings.`, 'bad');
      } else if (homeClub.isPlayer) {
        const holders = seasonTicketHolders(homeClub);
        const walkUp = Math.max(0, attendance - holders);
        addMoney(homeClub, 'Matchday tickets', Math.round(walkUp * price * ticketMultiplier(state.stadium)));
        addMoney(homeClub, 'Food and drink', Math.round(attendance * FINANCE.foodPerFan * foodPerFanMultiplier(state.stadium)));
        const vip = vipIncomePerMatch(homeClub, state.stadium, state.nation);
        if (vip) addMoney(homeClub, 'VIP boxes', vip);
      }
      if (g === pGroup) {
        // Keep full detail only for the player's own match.
        const isPlayerMatch = f.home === club.id || f.away === club.id;
        if (isPlayerMatch) playerMatch = result;
        groupResults.push(isPlayerMatch ? result : { ...result, events: result.events.filter((e) => e.type === 'goal'), minutes: undefined });
      }
    }
  }

  weeklyFinances(state, club, pGroup.tier);
  nonLeagueWeek(state, rng);
  weeklyPlayerUpkeep(state, idx, rng);
  dressingRoomWeek(state, rng);
  for (const line of scoutingWeek(state, rng, (p) => askingPrice(state, p), levelQuality(state) + 4)) addNews(state, 'Scout report', line, 'neutral');
  if (!shutting) generateBids(state, rng);
  // The AI market draws from its own stream so it doesn't reshuffle everything else that happens this week.
  const aiMoves = aiTransferWeek(state, new Rng((rng.state ^ 0x9e3779b9) >>> 0));
  const aiLine = transferNewsLine(aiMoves, pGroup.clubIds);
  if (aiLine) addNews(state, `Transfers in the ${pGroup.name}`, aiLine, 'neutral');
  const newBids = state.incomingBids.filter((b) => !bidsBefore.has(b.id));
  if (newBids.length) {
    const lines = newBids.map((b) => `${b.fromName} offer ${formatMoney(state, b.fee)} for ${fullName(state.players[b.playerId])}.`);
    pushAlert(state, 'bid', newBids.length === 1 ? 'A bid for one of your players' : `${newBids.length} bids for your players`, `${lines.join(' ')} Answer in the Transfers tab within 2 weeks.`);
  }
  if (club.finances.balance < 0) {
    state.overdraftWeeks++;
  } else state.overdraftWeeks = 0;
  if (state.week > 0 && state.week % 8 === 0) refreshStaffMarket(state, rng);
  if (state.week > 0 && state.week % 4 === 0) refreshTransferList(state, rng);
  for (const line of tickProjects(state)) addNews(state, 'Building work done', line, 'good');
  repayLoans(state);
  if (refreshSponsorOffers(state, rng) && state.week > 0) {
    addNews(state, 'Sponsor offers', 'Companies want to sponsor the club. Pick a deal in the Club tab.', 'neutral');
    pushAlert(state, 'sponsor', 'Sponsor offers', 'Companies want to sponsor the club. Pick a deal in Club → Sponsors.', 'good');
  }
  overdraftSteps(state, rng);
  managerWeek(state, rng);
  if (club.managerId !== managerBefore) {
    const latest = state.news.find((n) => n.tone === 'bad' && n.week === state.week && n.season === state.season);
    pushAlert(state, 'manager', latest?.title ?? 'Your manager has gone', latest?.body ?? 'A caretaker is in charge. Appoint a new manager under Club → People.', 'bad');
  }
  if (state.week === intakeWeek(state)) {
    const kids = youthIntake(state, rng);
    const body = `${kids.length} youngsters join the academy: ${kids.map((p) => `${fullName(p)} (${p.positions[0]}, ${p.age})`).join(', ')}. See them under Squad → Academy.`;
    addNews(state, 'Youth intake arrives', body, 'good');
    pushAlert(state, 'youth', 'Youth intake arrives', body, 'good');
  }
  // Four weeks before the league ends, warn about players who will leave in the summer.
  if (state.week === state.seasonWeeks - 5) {
    const body = academyLeaverWarning(state, 'when the next season starts');
    if (body) pushAlert(state, 'youth', 'Youngsters about to leave the academy', body, 'neutral');
    const contracts = expiringContractWarning(state, 'when the next season starts');
    if (contracts) pushAlert(state, 'contract', 'Contracts running out', contracts, 'neutral');
  }
  checkResignation(state);
  eventsWeek(state, rng);

  if (playerMatch) reportPlayerMatch(state, playerMatch);

  state.lastResults = groupResults;
  state.lastPlayerMatch = playerMatch;
  state.week++;
  state.rngState = rng.state;
  returnFinishedLoans(state);

  if (state.week >= state.seasonWeeks) endSeason(state);
  else windowAlerts(state, wasOpen);
  checkAchievements(state);
  return { playerMatch, groupResults };
}

/** Pop-ups for the transfer window opening or shutting this week. */
export function windowAlerts(state: GameState, wasOpen: boolean): void {
  const open = windowOpen(state);
  if (open === wasOpen) return;
  const status = windowStatus(state);
  if (open) {
    pushAlert(state, 'windowOpen', state.phase === 'seasonEnd' || state.week < SUMMER_WINDOW_WEEKS ? 'The summer transfer window is open' : 'The winter transfer window is open', `You can buy and sell players again. ${status.detail}`, 'good');
  } else {
    const left = state.incomingBids.length;
    if (left) state.incomingBids = [];
    pushAlert(
      state,
      'windowClosed',
      'The transfer window has closed',
      `No more buying or selling for now.${left ? ` ${left} unanswered bid${left === 1 ? '' : 's'} lapsed.` : ''} ${status.detail}`,
      'neutral',
    );
  }
}

/** Play this week's midweek cup ties on their own, before the weekend's league matches. */
export function playMidweek(state: GameState): WeekReport {
  const rng = new Rng(state.rngState);
  const idx = squadIndex(state);
  closeWeek(playerClub(state), state.season, state.week);
  const cup = playCupTies(state, rng, idx);
  state.midweekPlayed = state.season * 100 + state.week;
  state.rngState = rng.state;
  checkAchievements(state);
  return { playerMatch: cup.playerMatch, groupResults: cup.results };
}

/**
 * Fans won or lost by a result, as a multiplier on the fanbase. Results count
 * for more against a club with a different-sized following: beating a bigger
 * club wins many new fans, losing to a smaller one loses many. Over a season
 * this pulls every fanbase towards the size of the clubs it plays, and a cup
 * run against big clubs lets a small club get ahead.
 */
export function fanbaseChange(own: number, opponent: number, scored: number, conceded: number): number {
  const { perResult, sizePower, minRatio, maxRatio, drawShare } = FANS;
  const ratio = Math.max(minRatio, Math.min(maxRatio, opponent / Math.max(1, own)));
  const up = perResult * Math.pow(ratio, sizePower);
  const down = perResult / Math.pow(ratio, sizePower);
  if (scored > conceded) return 1 + up;
  if (scored < conceded) return 1 - down;
  // A draw with a bigger club is a good day; with a smaller one, a poor one.
  return 1 + (up - down) * drawShare;
}

export function updateClubAfterMatch(club: Club, scored: number, conceded: number, opponentFanbase = club.fanbase): void {
  const win = scored > conceded;
  const loss = scored < conceded;
  club.fanMood = Math.max(5, Math.min(100, club.fanMood + (win ? 4 : loss ? -4 : 0)));
  club.fanbase = Math.max(FANS.minFanbase, Math.round(club.fanbase * fanbaseChange(club.fanbase, opponentFanbase, scored, conceded)));
}

/**
 * The player club's regular weekly money, by category (costs negative). The
 * weekly finances pay exactly this; the finances page uses it for the budget.
 */
export function regularWeeklyMoney(state: GameState, club: Club = playerClub(state), tier: number = playerGroup(state).tier): Record<string, number> {
  const squad = squadOf(state, club.id);
  return {
    'Player wages': -squad.reduce((s, p) => s + p.wage, 0) - loanWageBill(state),
    'Manager wage': -state.managers[club.managerId].wage,
    'Club running costs': -Math.round(FINANCE.staffPerWeek[tier] * NATIONS[state.nation].money * 0.6),
    'Staff wages': -state.staff.reduce((sum, x) => sum + x.wage, 0),
    Scouting: -state.scouting.assignments.reduce((sum, a) => sum + regionCost(state, a.region), 0),
    'Stadium upkeep': -stadiumUpkeepFor(state.stadium),
    'TV money': tvPerWeek(tier, state.nation),
    Sponsors: sponsorIncome(state),
    Merchandise: Math.round(club.fanbase * FINANCE.merchPerFanPerWeek * (0.5 + club.fanMood / 100) * shopMultiplier(state.stadium) * effectMultiplier(state, 'merch')),
  };
}

function weeklyFinances(state: GameState, club: Club, tier: number): void {
  for (const [key, amount] of Object.entries(regularWeeklyMoney(state, club, tier))) if (amount) addMoney(club, key, amount);
  if (club.finances.balance < 0) {
    addMoney(club, 'Interest', -Math.round(-club.finances.balance * FINANCE.overdraftWeeklyRate));
    if (state.week % 4 === 0) {
      addNews(state, 'In the red', `The club is ${formatMoney(state, club.finances.balance)} overdrawn and paying interest every week. The board is watching.`, 'bad');
      state.boardTrust = Math.max(0, state.boardTrust - 2);
    }
  }
  // Fans dislike prices well above the going rate.
  const ref = defaultTicketPrice(tier) * (0.75 + club.reputation / 200);
  if (club.finances.ticketPrice > ref * 1.3) club.fanMood = Math.max(5, club.fanMood - 1);
  club.fanMood += (55 - club.fanMood) * 0.04;
}

/** Recovery, morale and (once a month in the season) development. The off-season has no development or playing-time grumbles. */
function weeklyPlayerUpkeep(state: GameState, idx: Map<number, Player[]>, rng: Rng, offseason = false): void {
  const monthly = !offseason && state.week > 0 && state.week % 4 === 0;
  const club = playerClub(state);
  const improvements: string[] = [];
  for (const p of Object.values(state.players)) {
    p.fitness = Math.min(100, p.fitness + SQUAD.fitnessRecovery);
    if (p.injuryWeeks > 0) {
      p.injuryWeeks--;
      if (p.injuryWeeks === 0 && p.clubId === club.id) addNews(state, `${fullName(p)} is fit again`, 'Back in contention for a place in the team.', 'good');
    }
    p.recentStarts *= 0.82;
    p.morale += (62 - p.morale) * 0.08;
    if (monthly) {
      const training = trainingFor(state, p);
      const change = monthlyDevelopment(rng, p, training, p.clubId === club.id && !p.loan ? coachFactor(state, p.positions[0]) : 1);
      if (p.clubId === club.id && Math.round(p.rating) - Math.round(p.rating - change) >= 1 && change > 0.8) {
        improvements.push(`${fullName(p)} (+${Math.round(change)})`);
      }
    }
  }
  if (improvements.length) {
    addNews(state, 'Training report', `Players improving this month: ${improvements.slice(0, 5).join(', ')}.`, 'good');
  }
  // Chemistry-related morale: unhappy squad players lose morale slowly.
  if (offseason) return;
  for (const squad of idx.values()) {
    for (const p of squad) {
      if (p.recentStarts < 0.5 && p.expectedPlaytime > 0.6) p.morale = Math.max(5, p.morale - 1.5);
    }
  }
}

export function reportPlayerMatch(state: GameState, m: MatchResult, competition?: string, neutral = false): void {
  const club = playerClub(state);
  const home = m.home === club.id;
  const us = home ? m.homeGoals : m.awayGoals;
  const them = home ? m.awayGoals : m.homeGoals;
  const opp = anyClub(state, home ? m.away : m.home);
  recordMatch(state, m, competition, neutral);
  noteMatch(state, m, competition);
  const verb = us > them ? 'beat' : us < them ? 'lost to' : 'drew with';
  const score = `${us}-${them}`;
  const scorers = m.events
    .filter((e) => e.type === 'goal' && e.side === (home ? 'home' : 'away'))
    .map((e) => state.players[e.playerId].lastName);
  addNews(
    state,
    `${competition ? `${competition}: ` : ''}${club.shortName} ${verb} ${opp.shortName} ${score}`,
    (neutral ? `At a neutral ground in front of ${m.attendance.toLocaleString()} fans. ` : home ? `At home in front of ${m.attendance.toLocaleString()} fans. ` : 'Away from home. ') + (scorers.length ? `Scorers: ${scorers.join(', ')}.` : ''),
    us > them ? 'good' : us < them ? 'bad' : 'neutral',
  );
  for (const e of m.events) {
    const p = state.players[e.playerId];
    if (!p || p.clubId !== club.id) continue;
    if (e.type === 'injury') addNews(state, `${fullName(p)} injured`, `Expected out for ${p.injuryWeeks} week${p.injuryWeeks === 1 ? '' : 's'}.`, 'bad');
    if (e.type === 'red') addNews(state, `${fullName(p)} suspended`, `Banned for the next ${p.banMatches} match${p.banMatches === 1 ? '' : 'es'}.`, 'bad');
  }
  for (const p of squadOf(state, club.id)) {
    if (p.banMatches > 0 && p.yellows % SQUAD.yellowBanEvery === 0 && m.events.some((e) => e.type === 'yellow' && e.playerId === p.id)) {
      addNews(state, `${fullName(p)} suspended`, `${p.yellows} yellow cards this season means a one-match ban.`, 'bad');
    }
  }
}

// ---------- season end ----------

function ppg(r: TableRow): number {
  return r.points / Math.max(1, r.played);
}

/**
 * The league season is over: final tables, direct promotion and relegation,
 * and the draw for the playoffs and the Continental Champions Cup, which are
 * played in the off-season weeks that follow. Next season's leagues are worked
 * out once the playoffs are decided (settleSeason).
 */
export function endSeason(state: GameState): void {
  const rng = new Rng(state.rngState);
  const nation = NATIONS[state.nation];
  const names = clubNames(state);
  const club = playerClub(state);
  const pGroup = playerGroup(state);
  const tables: TableRow[][][] = [];
  const po: Playoffs = { season: state.season, brackets: [], swaps: [], promoted: [], relegated: [], notes: {}, settled: false };

  // Final tables and direct movements.
  for (const rule of nation.tiers) {
    const groups = state.groups.filter((g) => g.tier === rule.tier);
    const tierTables = groups.map((g) => computeTable(g, names));
    const promoted: number[] = [];
    const relegated: number[] = [];
    if (rule.tier > 1) for (const t of tierTables) promoted.push(...t.slice(0, rule.upDirect).map((r) => r.clubId));
    if (rule.down > 0) {
      const all = tierTables.flatMap((t) => t.map((r, i) => ({ r, pos: i + 1 })));
      all.sort((a, b) => b.pos - a.pos || ppg(a.r) - ppg(b.r));
      relegated.push(...all.slice(0, rule.down).map((x) => x.r.clubId));
    }
    tables.push(tierTables);
    po.promoted.push(promoted);
    po.relegated.push(relegated);
  }

  // The playoffs: promotion brackets, and promotion/relegation ties against the tier above.
  for (const rule of nation.tiers) {
    const tierTables = tables[rule.tier - 1];
    let bracketIndex: number | undefined;
    if (rule.playoff) {
      const { from, to, winners, legs, finalLegs } = rule.playoff;
      const entrants = tierTables
        .flatMap((t) => t.slice(from - 1, to).map((r, i) => ({ r, pos: from + i })))
        .sort((a, b) => a.pos - b.pos || ppg(b.r) - ppg(a.r))
        .map((x) => x.r.clubId);
      // Snake the seeds into one bracket per promotion place.
      const brackets: number[][] = Array.from({ length: winners }, () => []);
      entrants.forEach((id, i) => {
        const lap = Math.floor(i / winners);
        const pos = lap % 2 === 0 ? i % winners : winners - 1 - (i % winners);
        brackets[pos].push(id);
      });
      bracketIndex = po.brackets.length;
      for (const seeds of brackets) po.brackets.push({ tier: rule.tier, seeds, legs, finalLegs, rounds: [] });
    }
    if (rule.vsUpper && rule.tier > 1) {
      const defender = tables[rule.tier - 2][0][rule.vsUpper.upperPos - 1]?.clubId;
      const challenger = rule.vsUpper.lowerPos !== undefined ? tierTables[0][rule.vsUpper.lowerPos - 1]?.clubId : undefined;
      const fromBracket = rule.vsUpper.lowerPos === undefined ? bracketIndex : undefined;
      if (defender !== undefined && (challenger !== undefined || fromBracket !== undefined)) {
        po.swaps.push({ tier: rule.tier, defender, challenger, fromBracket, legs: rule.vsUpper.legs });
      }
    }
  }
  startPlayoffs(state, po);
  // Sponsor offers were for the season just finished; new ones come with next season's targets.
  state.sponsorOffers = [];

  // Reputation for every club follows tier and finish.
  for (const rule of nation.tiers) {
    for (const t of tables[rule.tier - 1]) {
      t.forEach((row, i) => {
        const c = state.clubs[row.clubId];
        const target = [0, 80, 62, 47, 35, 24][rule.tier] + ((t.length / 2 - (i + 1)) / t.length) * 10;
        c.reputation = Math.round(c.reputation * 0.7 + target * 0.3);
        c.history.push({ season: state.season, tier: rule.tier, position: i + 1, group: state.groups.find((g) => g.clubIds.includes(row.clubId))!.name });
      });
    }
  }

  // Player club summary. A club in the playoffs learns its fate when they are over.
  const pTable = computeTable(pGroup, names);
  const position = pTable.findIndex((r) => r.clubId === club.id) + 1;
  const champions = pGroup.tier === 1 && position === 1;
  const pending = inPlayoffs(state);
  state.lastSeasonSummary = {
    season: state.season,
    tier: pGroup.tier,
    groupName: pGroup.name,
    position,
    outcome: champions ? 'champions' : 'stayed',
    objective: objectiveLabel(state, state.objective, pGroup.tier),
    objectiveMet: false,
    playoffNotes: [],
    movements: [],
    cupNotes: cupSeasonNotes(state),
    playoffPending: pending || undefined,
  };
  recordSeasonEnd(state);
  const wasOpen = windowOpen(state);
  state.phase = 'seasonEnd';

  if (pending) {
    addNews(state, `${club.name} finish ${ordinal(position)} in the ${pGroup.name}`, 'The playoffs decide where the club plays next season. They are played over the next few weeks.', 'neutral');
  } else {
    seasonResult(state, po.promoted[pGroup.tier - 1].includes(club.id), po.relegated[pGroup.tier - 1].includes(club.id));
  }
  const tier1Champion = tables[0][0][0].clubId;
  if (!champions) addNews(state, `${names[tier1Champion]} win the ${nation.tiers[0].name}`, 'The national champions are crowned.', 'neutral');

  // The Continental Champions Cup follows the season, from the top tier's final table.
  startContinental(state, rng, tables[0][0]);
  windowAlerts(state, wasOpen);
  // Last call for academy youngsters who are too old for next season.
  const leaverWarning = academyLeaverWarning(state, 'when the next season starts, after the summer break');
  if (leaverWarning) pushAlert(state, 'youth', 'Last chance to keep academy youngsters', leaverWarning, 'neutral');
  const contractWarning = expiringContractWarning(state, 'when the next season starts, after the summer break');
  if (contractWarning) pushAlert(state, 'contract', 'Last chance to renew contracts', contractWarning, 'neutral');

  closeSeason(club, state.season);
  if (playoffsDone(po)) settleSeason(state, rng);
  state.rngState = rng.state;
}

/** Prize money, board, fans and trophies for how the player's club finished, once its fate is known. */
function seasonResult(state: GameState, promotedNow: boolean, relegatedNow: boolean): void {
  const s = state.lastSeasonSummary!;
  const club = playerClub(state);
  const nation = NATIONS[state.nation];
  const pGroup = playerGroup(state);
  const { tier, position } = s;
  const champions = tier === 1 && position === 1;
  let achieved: number = levelForPosition(state, tier, pGroup.clubIds.length, position);
  if (promotedNow) achieved = 4;
  if (relegatedNow) achieved = -1;
  const met = achieved >= state.objective;
  const oneBelow = achieved === state.objective - 1;
  s.outcome = champions ? 'champions' : promotedNow ? 'promoted' : relegatedNow ? 'relegated' : 'stayed';
  s.objectiveMet = met;
  s.playoffPending = undefined;

  // Money, trust and fans.
  const prize = prizeMoney(tier, position, pGroup.clubIds.length, state.nation);
  addMoney(club, 'Prize money', prize);
  if (promotedNow) addMoney(club, 'Prize money', Math.round(FINANCE.promotionBonus[tier] * nation.money));
  state.boardTrust = Math.max(0, Math.min(100, state.boardTrust + (met ? (achieved > state.objective ? 15 : 10) : oneBelow ? 0 : -12)));
  for (const line of sponsorSeasonEnd(state, promotedNow, champions)) addNews(state, line.met ? 'Sponsor bonus' : 'Sponsor target missed', line.text, line.met ? 'good' : 'neutral');
  if (promotedNow) state.trophies.push(`Promotion from the ${s.groupName}, ${s.season}/${String(s.season + 1).slice(2)}`);
  if (position === 1) state.trophies.push(`${s.groupName} champions, ${s.season}/${String(s.season + 1).slice(2)}`);
  adjustRelation(state, met ? 8 : -8);
  club.fanMood = Math.max(5, Math.min(100, club.fanMood + (promotedNow ? 20 : relegatedNow ? -20 : met ? 5 : -5)));
  club.fanbase = Math.round(club.fanbase * (promotedNow ? 1.15 : relegatedNow ? 0.9 : champions ? 1.2 : met ? 1.03 : 0.99));

  const headline = champions
    ? `${club.name} are champions!`
    : promotedNow
      ? `Promoted! ${club.name} go up to the ${nation.tiers[tier - 2].name}`
      : relegatedNow
        ? `Relegated: ${club.name} drop to the ${nation.tiers[tier].name}`
        : `${club.name} finish ${ordinal(position)} in the ${s.groupName}`;
  addNews(state, headline, `Prize money: ${formatMoney(state, prize)}. Board target was "${s.objective}": ${met ? 'met' : oneBelow ? 'just missed, the board understands' : 'missed'}.`, promotedNow || champions ? 'good' : relegatedNow ? 'bad' : 'neutral');
}

/** The playoffs are decided: work out next season's leagues, and the player's club's fate if it was in them. */
function settleSeason(state: GameState, rng: Rng): void {
  const po = state.playoffs;
  if (!po || po.settled) return;
  const nation = NATIONS[state.nation];
  const names = clubNames(state);
  const me = state.playerClubId;
  const summary = state.lastSeasonSummary;

  // Movement lines for the summary.
  const movements: string[] = [];
  for (const rule of nation.tiers) {
    const up = po.promoted[rule.tier - 1];
    const down = po.relegated[rule.tier - 1];
    if (up.length) movements.push(`Up from the ${rule.name}: ${up.map((id) => names[id]).join(', ')}`);
    if (down.length) movements.push(`Down from the ${rule.name}: ${down.map((id) => names[id]).join(', ')}`);
  }

  // Next season's groups. They are applied when the next season starts,
  // so the final tables stay readable on the season-end screen.
  const pending: Record<string, number[]> = {};
  for (const rule of nation.tiers) {
    const leaving = new Set([...po.promoted[rule.tier - 1], ...po.relegated[rule.tier - 1]]);
    const arriving = [
      ...(rule.tier > 1 ? po.relegated[rule.tier - 2] : []),
      ...(rule.tier < nation.tiers.length ? po.promoted[rule.tier] : []),
    ];
    rng.shuffle(arriving);
    const tierGroups = state.groups.filter((x) => x.tier === rule.tier);
    for (const g of tierGroups) {
      const ids = g.clubIds.filter((id) => !leaving.has(id));
      while (ids.length < rule.size && arriving.length) ids.push(arriving.pop()!);
      pending[g.id] = ids;
    }
    if (arriving.length) {
      // Should not happen when the rules balance; put any extras in the smallest group.
      const smallest = [...tierGroups].sort((a, b) => pending[a.id].length - pending[b.id].length)[0];
      pending[smallest.id].push(...arriving);
    }
  }
  state.pendingGroups = pending;
  po.settled = true;

  if (summary && summary.season === po.season) {
    summary.movements = movements;
    summary.playoffNotes = playoffNotesFor(state, summary.tier);
    if (summary.playoffPending) seasonResult(state, po.promoted[summary.tier - 1].includes(me), po.relegated[summary.tier - 1].includes(me));
  }
}

// ---------- the off-season ----------

/** The club's playoff or continental match in this off-season week, if it has one to play. */
export function offseasonMatchNow(state: GameState): CupMatch | undefined {
  if (state.phase !== 'seasonEnd' || offseasonOver(state)) return undefined;
  const week = offWeek(state);
  return continentalMatchNow(state) ?? playoffMatchesFor(state).find((m) => m.week === week && !m.played);
}

/** The club still has playoff or continental matches to come this off-season. */
export function offseasonMatchesLeft(state: GameState): boolean {
  if (state.phase !== 'seasonEnd') return false;
  return continentalRunning(state) || stillInPlayoffs(state);
}

/** After playoff matches: settle the season once every playoff is decided, or the player's club's fate as soon as it is known. */
function afterPlayoffMatches(state: GameState, rng: Rng): void {
  const po = state.playoffs;
  if (!po || po.settled) return;
  if (playoffsDone(po)) {
    settleSeason(state, rng);
    return;
  }
  const s = state.lastSeasonSummary;
  if (s?.playoffPending && s.season === po.season && !stillInPlayoffs(state)) {
    seasonResult(state, po.promoted[s.tier - 1].includes(state.playerClubId), po.relegated[s.tier - 1].includes(state.playerClubId));
  }
}

/** Play the club's off-season match due this week. Once it has no other match this week, the week moves on. */
export function playOffseasonMatch(state: GameState): WeekReport {
  const m = offseasonMatchNow(state);
  if (!m) return playOffseasonWeek(state);
  const rng = new Rng(state.rngState);
  const club = playerClub(state);
  const wasOpen = windowOpen(state);
  const key = state.season * 100 + state.week;
  if (state.midweekPlayed !== key) {
    closeWeek(club, state.season, state.week);
    state.midweekPlayed = key;
  }
  const res = m.competition === 'continental'
    ? playContinentalUpTo(state, rng, m.week)
    : playPlayoffWeek(state, rng, squadIndex(state), offWeek(state), new Set());
  afterPlayoffMatches(state, rng);
  state.rngState = rng.state;
  if (!offseasonMatchNow(state)) playOffseasonWeek(state);
  windowAlerts(state, wasOpen);
  checkAchievements(state);
  return { playerMatch: res.playerMatch, groupResults: res.results };
}

/**
 * One off-season week for everyone: the playoff and continental matches due
 * (the club's own too, if it has not played it yet), then recovery, scouting
 * and building work. No weekly money is paid or received.
 */
export function playOffseasonWeek(state: GameState): WeekReport {
  if (state.phase !== 'seasonEnd' || offseasonOver(state)) return { playerMatch: null, groupResults: [] };
  const rng = new Rng(state.rngState);
  const idx = squadIndex(state);
  const club = playerClub(state);
  const week = offWeek(state);
  if (state.midweekPlayed !== state.season * 100 + state.week) closeWeek(club, state.season, state.week);
  state.midweekPlayed = undefined;
  const wasOpen = windowOpen(state);

  const cc = playContinentalWeek(state, rng, week);
  const po = playPlayoffWeek(state, rng, idx, week, new Set());
  afterPlayoffMatches(state, rng);

  // No weekly money in the off-season (wages, TV, sponsors, upkeep, loan repayments): only matches and transfers move money.
  weeklyPlayerUpkeep(state, idx, rng, true);
  for (const line of scoutingWeek(state, rng, (p) => askingPrice(state, p), levelQuality(state) + 4)) addNews(state, 'Scout report', line, 'neutral');
  if (week % 4 === 3) refreshTransferList(state, rng);
  for (const line of tickProjects(state)) addNews(state, 'Building work done', line, 'good');

  state.week++;
  state.rngState = rng.state;
  windowAlerts(state, wasOpen);
  if (offseasonOver(state)) addNews(state, 'Pre-season is here', `The off-season is over. Season ${state.season + 1}/${String(state.season + 2).slice(2)} can start.`, 'neutral');
  checkAchievements(state);
  return { playerMatch: cc.playerMatch ?? po.playerMatch, groupResults: [...po.results, ...cc.results] };
}

/** Play out what is left of the off-season without the chairman, the club's own matches included. */
export function finishOffseason(state: GameState): void {
  while (state.phase === 'seasonEnd' && !offseasonOver(state)) playOffseasonWeek(state);
  const po = state.playoffs;
  if (!po || po.settled || po.season !== state.season) return;
  // Only an unusual save could get here: decide what is left straight away.
  const rng = new Rng(state.rngState);
  const idx = squadIndex(state);
  for (let w = OFFSEASON_WEEKS; w < OFFSEASON_WEEKS + 20 && !playoffsDone(po); w++) {
    for (const b of po.brackets) for (const r of b.rounds) if (r.weeks[0] < w && r.ties.some((t) => t.winner === undefined)) r.weeks = r.weeks.map((_, i) => w + i);
    for (const s of po.swaps) if (s.round && s.round.weeks[0] < w && s.round.ties[0].winner === undefined) s.round.weeks = s.round.weeks.map((_, i) => w + i);
    playPlayoffWeek(state, rng, idx, w, new Set());
  }
  settleSeason(state, rng);
  state.rngState = rng.state;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// ---------- between seasons ----------

const LINE_TARGET: Record<string, number> = { GK: 2, DEF: 8, MID: 7, ATT: 5 };

function positionToFill(squad: Player[], rng: Rng): Position {
  const counts: Record<string, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const p of squad) counts[lineOf(p.positions[0])]++;
  const short = Object.keys(LINE_TARGET).filter((l) => counts[l] < LINE_TARGET[l]);
  const line = short.length ? short[0] : rng.pick(['DEF', 'MID', 'ATT']);
  return rng.pick(SQUAD_TEMPLATE.filter((p) => lineOf(p) === line));
}

/** Ageing, retirements, youth intake, AI squad turnover, then the new season. */
export function beginNextSeason(state: GameState): void {
  // Any off-season weeks left pass first, with the playoffs and the continental cup.
  finishOffseason(state);
  const rng = new Rng(state.rngState);
  const club = playerClub(state);
  const newId = () => state.nextId++;

  // The continental cup is finished before the next season; its foreign squads are no longer needed.
  finishContinental(state, rng);
  // Last look at the finished season (its cups, its final table) before it is cleared away.
  checkAchievements(state);
  recordSeasonRollover(state);
  if (state.continental) {
    state.continental.foreignPlayers = {};
    state.continental.foreignManagers = {};
  }
  // Every player's season goes into their career history before clubs change and stats reset.
  closeSeasonHistory(state);

  if (state.pendingGroups) {
    for (const g of state.groups) if (state.pendingGroups[g.id]) g.clubIds = state.pendingGroups[g.id];
    state.pendingGroups = null;
  }

  // Free agents nobody signed all season give up on the game.
  for (const p of Object.values(state.players)) {
    if (p.clubId === 0 && !p.abroadClub && (p.freeSince ?? 0) <= state.season) delete state.players[p.id];
  }

  // Contracts run down. Your players leave for free when theirs ends.
  const leaving: string[] = [];
  for (const p of Object.values(state.players)) {
    if ((p.clubId === 0 && !p.abroadClub) || p.academy) continue;
    p.contractYears--;
    if (p.contractYears > 0) continue;
    if (p.clubId === club.id) {
      if (p.loan) endLoan(state, p.id);
      leaving.push(fullName(p));
      p.clubId = 0;
      p.listed = false;
      p.freeSince = state.season;
      p.sellOnPct = undefined;
      p.releaseClause = undefined;
    } else if (p.clubId > 0 && rng.chance(0.15)) {
      // Some players at other clubs run down their deals and become free agents.
      p.clubId = 0;
      p.listed = false;
      p.freeSince = state.season;
    } else p.contractYears = rng.int(1, 4);
  }
  if (leaving.length) {
    addNews(state, 'Contracts expired', `Leaving on a free: ${leaving.join(', ')}.`, 'bad');
    pushAlert(state, 'contract', 'Contracts expired', `Leaving on a free: ${leaving.join(', ')}.`, 'bad');
  }
  state.incomingBids = [];
  // Manager contracts run down too; yours renews itself unless you replace them.
  for (const m of Object.values(state.managers)) m.contractYears = Math.max(0, (m.contractYears ?? 1) - 1) || rng.int(1, 3);

  // Ageing and retirement.
  for (const p of Object.values(state.players)) {
    p.age++;
    const retireFrom = p.positions[0] === 'GK' ? 35 : 33;
    const chance = p.age >= 38 ? 1 : p.age >= retireFrom ? (p.age - retireFrom + 1) * 0.22 : 0;
    if (chance > 0 && rng.chance(chance)) {
      if (p.clubId === club.id) addNews(state, `${fullName(p)} retires`, `After a career ending at ${p.age}, ${p.lastName} hangs up the boots.`, 'neutral');
      delete state.players[p.id];
      continue;
    }
    p.yellows = 0;
    p.banMatches = 0;
    p.seasonApps = 0;
    p.seasonGoals = 0;
    p.seasonAssists = 0;
    p.seasonRatingSum = 0;
    p.fitness = 100;
  }
  for (const m of Object.values(state.managers)) m.age++;

  const idx = squadIndex(state);
  for (const g of state.groups) {
    const tierQuality = TIER_QUALITY[g.tier] + NATIONS[state.nation].strength;
    for (const id of g.clubIds) {
      const c = state.clubs[id];
      const squad = idx.get(id) ?? [];
      if (c.isPlayer) {
        // Keep at least the minimum squad size, with youngsters from the academy.
        while (squad.length < SQUAD.minSize) squad.push(aiYouthPlayer(state, rng, id, positionToFill(squad, rng)));
        setExpectations(squad);
        continue;
      }
      // AI clubs: let their weakest players go, bring through their own youngsters,
      // then fill the squad with free agents. Transfers follow after the summer.
      // Players on loan from you are not theirs to release.
      for (let i = squad.length - 1; i >= 0; i--) if (squad[i].loan) squad.splice(i, 1);
      squad.sort((a, b) => a.rating - b.rating);
      // Only as many as the club can expect to replace: it keeps at least 19.
      const replace = Math.max(0, Math.min(5, squad.length - (SQUAD.size - 3)));
      for (let i = 0; i < replace; i++) {
        const out = squad[i];
        if (out.rating < tierQuality - 2 || rng.chance(0.15)) {
          // Released players join the free agents; the very weakest drop out of the game.
          if (out.rating >= tierQuality - 15) {
            out.clubId = 0;
            out.listed = false;
            out.contractYears = 0;
            out.freeSince = state.season;
          } else delete state.players[out.id];
        }
      }
      const kept = squad.filter((p) => state.players[p.id] && p.clubId === id);
      for (let i = aiIntakeSize(c.academy); i > 0; i--) kept.push(aiYouthPlayer(state, rng, id, positionToFill(kept, rng)));
      // Free agents fill the gaps; the summer counts as next season. The summer transfers after this top up the rest.
      while (kept.length < SQUAD.size) {
        const signed = signFreeAgentFor(state, rng, id, positionToFill(kept, rng), tierQuality, state.season + 1);
        if (!signed) break;
        kept.push(signed);
      }
      setExpectations(kept);
      // Old managers retire.
      const m = state.managers[c.managerId];
      if (m.age > 66) {
        const mid = newId();
        state.managers[mid] = createManager(rng, mid, state.nation, tierQuality + rng.normal() * 6, worldNames(state));
        c.managerId = mid;
        delete state.managers[m.id];
      }
    }
  }

  // Ticket price follows the new tier when it was at the old default.
  const newTier = playerGroup(state).tier;
  const oldTier = state.lastSeasonSummary?.tier ?? newTier;
  if (club.finances.ticketPrice === defaultTicketPrice(oldTier)) club.finances.ticketPrice = defaultTicketPrice(newTier);

  state.season++;
  const summerMoves = aiSummerTransfers(state, rng);
  const summerLine = transferNewsLine(summerMoves, playerGroup(state).clubIds);
  if (summerLine) addNews(state, `Summer transfers in the ${playerGroup(state).name}`, summerLine, 'neutral');
  topUpPools(state, rng);
  refreshTransferList(state, rng, true);
  topUpFreeManagers(state, rng);
  for (const line of academySeasonStart(state)) {
    addNews(state, 'Academy', line, 'neutral');
    pushAlert(state, 'youth', 'Youngsters leave the academy', line, 'neutral');
  }
  const ended = sponsorNewSeason(state);
  if (ended.length) addNews(state, 'Sponsor deals ended', `${ended.join(', ')}. New offers are waiting in the Club tab.`, 'neutral');
  refreshStaffMarket(state, rng);
  state.rngState = rng.state;
  startSeason(state);
  const ending = expiringContractWarning(state, 'next summer');
  if (ending) {
    addNews(state, 'Contracts ending this season', ending, 'neutral');
    pushAlert(state, 'contract', 'Contracts ending this season', ending, 'neutral');
  }
  checkAchievements(state);
}

/** First-team players (loaned-out ones included) whose contracts end this summer. */
export function expiringContracts(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === state.playerClubId && !p.academy && p.contractYears === 1);
}

/** Pop-up text naming the players whose contracts run out, or null when nobody's does. */
export function expiringContractWarning(state: GameState, when: string): string | null {
  const ending = expiringContracts(state);
  if (!ending.length) return null;
  const names = ending.map((p) => `${fullName(p)}${p.loan ? ` (on loan at ${p.loan.clubName})` : ''}`).join(', ');
  const loaned = ending.some((p) => p.loan) ? ' For players out on loan, use New contract in Squad → Loans.' : '';
  return `${names} will leave for free ${when} unless ${ending.length === 1 ? 'he signs a new deal' : 'they sign new deals'}. Offer one from the player card.${loaned}`;
}

/** Bring saves from older versions up to date. */
// ---------- money trouble, managers and the board ----------

/** The player the board would sell if the overdraft runs its course: the most valuable one the club owns. */
export function forcedSaleCandidate(state: GameState): Player | undefined {
  const club = playerClub(state);
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.academy);
  // The board sells someone who has been at the club a while, if it can.
  const settled = squad.filter((p) => !movedThisSeason(state, p));
  return (settled.length ? settled : squad).sort((a, b) => playerValue(b) - playerValue(a))[0];
}

/** Weeks left before the board forces a sale, counting this one. */
export function weeksToForcedSale(state: GameState): number {
  return FORCED_SALE_AFTER_WEEKS - (state.overdraftWeeks % FORCED_SALE_AFTER_WEEKS);
}

/** Warn the chairman, news feed and pop-up, as the overdraft heads for a forced sale. */
function overdraftWarning(state: GameState, title: string, body: string): void {
  addNews(state, title, body, 'bad');
  pushAlert(state, 'finance', title, body, 'bad');
}

/** The overdraft gets worse in steps: interest, then an embargo, then a forced sale. Each step is announced in advance. */
function overdraftSteps(state: GameState, rng: Rng): void {
  const club = playerClub(state);
  const w = state.overdraftWeeks;
  if (w <= 0) return;
  const left = weeksToForcedSale(state);
  const star = forcedSaleCandidate(state);
  const starName = star ? fullName(star) : 'your most valuable player';
  const plural = (n: number) => `${n} week${n === 1 ? '' : 's'}`;
  if (w === EMBARGO_AFTER_WEEKS) {
    state.boardTrust = Math.max(0, state.boardTrust - 5);
    club.fanMood = Math.max(5, club.fanMood - 5);
    overdraftWarning(state, 'Transfer embargo', `After two months in the red, the league bans you from buying players until the balance is positive again. You can still sell. If the balance is still below zero in ${plural(left)}, the board will sell ${starName}.`);
  } else if (w % FORCED_SALE_AFTER_WEEKS === 1) {
    overdraftWarning(state, 'The club is in the red', `The balance has dropped below zero. You pay interest every week you stay there. Get it back above zero within ${plural(left)}, or the board will sell ${starName} to cover the debt. Sell players, take a bank loan or cut costs in the Finances tab.`);
  } else if (left === 4 || left === 1) {
    overdraftWarning(state, left === 1 ? 'Final warning: forced sale next week' : `Forced sale in ${plural(left)}`, `The board will sell ${starName} below their value if the balance is still below zero ${left === 1 ? 'after next week' : `in ${plural(left)}`}. Sell players, take a bank loan or cut costs to stop it.`);
  }
  if (w % FORCED_SALE_AFTER_WEEKS !== 0 || !star) return;
  const buyers = state.groups.filter((g) => g.tier < playerGroup(state).tier || g.tier === 1).flatMap((g) => g.clubIds).filter((id) => id !== club.id);
  const buyerId = rng.pick(buyers);
  const fee = Math.round(playerValue(star) * 0.8);
  star.clubId = buyerId;
  star.movedSeason = transferSeason(state);
  star.loan = undefined;
  star.listed = false;
  star.transferRequest = undefined;
  star.sellOnPct = undefined;
  star.releaseClause = undefined;
  star.contractYears = 3;
  star.wage = Math.round(wageFor(star.rating));
  state.incomingBids = state.incomingBids.filter((b) => b.playerId !== star.id);
  addMoney(club, 'Player sales', fee);
  state.transferLog.unshift({ season: state.season, week: state.week, playerName: fullName(star), fromName: club.name, toName: state.clubs[buyerId].name, fee, direction: 'out' });
  state.boardTrust = Math.max(0, state.boardTrust - 10);
  club.fanMood = Math.max(5, club.fanMood - 10);
  const body = `After ${plural(w)} in the red, the board sold ${fullName(star)} to ${state.clubs[buyerId].name} for ${formatMoney(state, fee)}, below their value. ${club.finances.balance < 0 ? `The balance is still below zero, so they will sell again in ${plural(FORCED_SALE_AFTER_WEEKS)} unless it recovers.` : 'The balance is back above zero.'}`;
  addNews(state, 'Forced sale', body, 'bad');
  pushAlert(state, 'finance', 'Forced sale', body, 'bad');
}

export const FORCED_SALE_AFTER_WEEKS = 16;

function managerWeek(state: GameState, rng: Rng): void {
  // Window closing: did you listen to the manager's wishlist?
  const open = windowOpen(state);
  const wishes = managerWishlist(state).map((w) => w.position as string);
  if (open && state.windowWishes.length === 0 && wishes.length) state.windowWishes = wishes;
  if (!open && state.windowWishes.length) {
    const ignored = state.windowWishes.filter((pos) => wishes.includes(pos)).length;
    if (ignored === 0) {
      adjustRelation(state, 8);
      addNews(state, 'The manager is pleased', 'You delivered on the transfer wishlist.', 'good');
    } else if (ignored === state.windowWishes.length) {
      adjustRelation(state, -10);
      addNews(state, 'The manager is unhappy', `None of the positions on the wishlist were strengthened this window.`, 'bad');
    }
    state.windowWishes = [];
  }
  if (state.week > 0 && state.week % 4 === 0) {
    const positions = new Map<number, { pos: number; size: number }>();
    for (const g of state.groups) {
      const t = computeTable(g);
      t.forEach((r, i) => positions.set(r.clubId, { pos: i + 1, size: t.length }));
    }
    // Only sack once a few matches have been played.
    if (state.week > 10) for (const line of aiManagerChanges(state, rng, (id) => positions.get(id) ?? { pos: 1, size: 20 })) addNews(state, 'Manager sacked', line, 'neutral');
    topUpFreeManagers(state, rng);
    const poached = maybePoach(state, rng);
    if (poached) addNews(state, 'Manager poached!', poached, 'bad');
    if (state.managerRelation < 15 && rng.chance(0.3)) {
      const club = playerClub(state);
      const m = state.managers[club.managerId];
      const caretaker = state.nextId++;
      state.managers[caretaker] = createManager(rng, caretaker, state.nation, m.quality - 8, worldNames(state));
      state.managers[caretaker].name += ' (caretaker)';
      state.freeManagers.push(m.id);
      club.managerId = caretaker;
      state.managerRelation = 55;
      addNews(state, `${m.name} walks out`, 'Fed up with how the club is run, the manager has resigned. A caretaker is in charge until you appoint someone in the Club tab.', 'bad');
    }
  }
}

function checkResignation(state: GameState): void {
  const club = playerClub(state);
  const now = state.season * 100 + state.week;
  if (state.resignRequest || now < state.resignCooldown) return;
  if (state.boardTrust < 15 && club.fanMood < 22) {
    state.resignRequest = true;
    addNews(state, 'The board asks you to resign', 'Board trust and fan mood are at rock bottom. You can step down or refuse and fight on.', 'bad');
  }
}

export function refuseResignation(state: GameState): void {
  state.resignRequest = false;
  state.resignCooldown = state.season * 100 + state.week + 12;
  state.boardTrust = Math.min(100, state.boardTrust + 5);
  noteResignRefused(state);
}

/** Step down: the career ends with a summary. */
export function resign(state: GameState): void {
  const club = playerClub(state);
  const history = club.history;
  const bestTier = Math.min(playerGroup(state).tier, ...history.map((h) => h.tier));
  const promotions = state.trophies.filter((t) => t.startsWith('Promotion')).length;
  const relegations = history.filter((h, i) => i > 0 && h.tier > history[i - 1].tier).length;
  const signings = state.transferLog.filter((t) => t.direction === 'in').sort((a, b) => b.fee - a.fee).slice(0, 3).map((t) => `${t.playerName} (${t.fee ? formatMoney(state, t.fee) : 'free'})`);
  state.resignRequest = false;
  state.career = {
    reason: 'resigned',
    seasons: state.season - state.startSeason + (state.phase === 'seasonEnd' ? 1 : 0),
    startSeason: state.startSeason,
    endSeason: state.season,
    titles: state.trophies.filter((t) => !t.startsWith('Promotion')),
    promotions,
    relegations,
    bestTier,
    bestSignings: signings,
  };
}

export function migrate(state: GameState): GameState {
  if (!state.staff) {
    const rng = new Rng(state.rngState);
    for (const p of Object.values(state.players)) {
      p.contractYears ??= rng.int(1, 4);
      p.region ??= state.nation;
      p.bandSeed ??= rng.next();
    }
    state.staffMarket = [];
    state.scouting = { assignments: [], known: {}, shortlist: [] };
    state.incomingBids = [];
    state.transferLog = [];
    state.overdraftWeeks = 0;
    initTransferSystems(state, rng);
    state.rngState = rng.state;
  }
  if (!state.stadium) {
    const rng = new Rng(state.rngState);
    const club = playerClub(state);
    state.stadium = stadiumFor(club.stadiumCapacity, club.town);
    club.stadiumCapacity = stadiumCapacity(state.stadium);
    for (const m of Object.values(state.managers)) {
      m.ambition ??= rng.int(1, 5);
      m.contractYears ??= rng.int(1, 3);
    }
    initClubSystems(state, rng);
    state.rngState = rng.state;
  }
  // Saves from before rating progress was tracked start counting from now.
  for (const p of Object.values(state.players)) p.seasonStartRating ??= p.rating;
  // Saves from before the cups: start them now if enough of the season is left, otherwise next season.
  migrateCups(state);
  state.continental ??= null;
  if (state.cup === undefined) {
    if (state.phase === 'season') {
      const rng = new Rng(state.rngState);
      setupCups(state, rng, state.week + 1);
      state.rngState = rng.state;
    } else {
      state.cup = null;
      state.continental = null;
    }
  }
  state.victory ??= null;
  // Saves from before the off-season weeks: the playoffs were already decided at season end.
  // A save caught in the summer starts its off-season at the continental matchday it was waiting for.
  if (state.playoffs === undefined) {
    state.playoffs = null;
    if (state.phase === 'seasonEnd') {
      const cc = state.continental;
      const step = cc && cc.season === state.season ? cc.step : CONTINENTAL_STEPS;
      state.week = state.seasonWeeks + (step < CONTINENTAL_STEPS ? continentalStepWeek(step) : 0);
    }
  }
  // Saves from before sponsor targets: replace the old offers.
  {
    const rng = new Rng(state.rngState);
    migrateSponsors(state, rng);
    state.rngState = rng.state;
  }
  // Saves from before AI clubs traded start with an empty feed.
  state.leagueTransfers ??= [];
  // Saves from before club events start with none.
  eventsOf(state);
  // Saves from before the Onomaverse names: give duplicate players new names, once.
  migrateNames(state);
  // Saves from before the CD to CB rename.
  migratePositions(state);
  // Saves from before the dressing room start with a friendship or two.
  dressingRoomOf(state);
  return state;
}

/** Stadium, sponsors, loans, the manager pool and the board for a new or migrated save. */
export function initClubSystems(state: GameState, rng: Rng): void {
  const club = playerClub(state);
  state.stadium ??= stadiumFor(club.stadiumCapacity, club.town);
  club.stadiumCapacity = stadiumCapacity(state.stadium);
  state.sponsors = [];
  state.sponsorOffers = [];
  state.loans = [];
  state.freeManagers = [];
  state.managerRelation = 65;
  state.windowWishes = [];
  state.resignCooldown = 0;
  state.resignRequest = false;
  state.career = null;
  state.trophies = [];
  state.startSeason ??= state.season;
  topUpFreeManagers(state, rng);
  refreshSponsorOffers(state, rng);
}

export function promotionPlaces(state: GameState): number {
  return promotedCount(tierRule(state.nation, playerGroup(state).tier));
}

export function boardMood(state: GameState): string {
  const t = state.boardTrust;
  const f = playerClub(state).fanMood;
  const board = t >= 75 ? 'The board is delighted with you.' : t >= 50 ? 'The board is content.' : t >= 30 ? 'The board is getting restless.' : 'The board is losing patience.';
  const fans = f >= 75 ? 'Fans are buzzing.' : f >= 50 ? 'Fans are behind the team.' : f >= 30 ? 'Fans are grumbling.' : 'Fans are angry.';
  return `${board} ${fans}`;
}
