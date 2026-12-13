import { FINANCE, SQUAD, TIER_QUALITY, TIER_SPREAD, wageFor } from './config';
import {
  addMoney, defaultTicketPrice, expectedAttendance, prizeMoney, seasonTicketHolders, seasonTicketPrice, sponsorPerWeek,
  stadiumUpkeep, tvPerWeek,
} from './finance';
import { computeTable, makeFixtures, PRESEASON_WEEKS, tierRule } from './league';
import { applyMatchToPlayers, prepareSide, simulateMatch, type Side } from './match';
import { leagueWeeks, NATIONS, promotedCount } from './nations';
import { createPlayer, fullName, monthlyDevelopment, setExpectations, SQUAD_TEMPLATE } from './players';
import { lineOf } from './positions';
import { Rng } from './rng';
import type {
  Club, Fixture, GameState, LeagueGroup, MatchResult, NewsItem, ObjectiveLevel, Player, Position, SeasonSummary, TableRow,
} from './types';
import { createManager, initTransferSystems } from './worldgen';
import { scoutingWeek, regionCost, topUpPools } from './scouting';
import { bestStars, coachFactor, physioFactor, refreshStaffMarket } from './staff';
import { askingPrice, EMBARGO_AFTER_WEEKS, generateBids, levelQuality } from './transfers';

// ---------- lookups ----------

export function squadIndex(state: GameState): Map<number, Player[]> {
  const idx = new Map<number, Player[]>();
  for (const p of Object.values(state.players)) {
    const list = idx.get(p.clubId);
    if (list) list.push(p);
    else idx.set(p.clubId, [p]);
  }
  return idx;
}

export function squadOf(state: GameState, clubId: number): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === clubId);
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
  return prepareSide(club, state.managers[club.managerId], squad ?? squadOf(state, clubId));
}

function addNews(state: GameState, title: string, body: string, tone: NewsItem['tone'] = 'neutral'): void {
  state.news.unshift({ id: state.nextId++, week: state.week, season: state.season, title, body, tone });
  state.news = state.news.slice(0, 60);
}

export function formatMoney(state: GameState, n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  let s: string;
  if (a >= 1_000_000) s = (a / 1_000_000).toFixed(a >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, '') + 'm';
  else if (a >= 10_000) s = Math.round(a / 1000) + 'k';
  else if (a >= 1000) s = (a / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  else s = String(Math.round(a));
  return `${sign}${state.settings.currency}${s}`;
}

export function formatWage(state: GameState, weekly: number): string {
  const mult = state.settings.wagePeriod === 'week' ? 1 : state.settings.wagePeriod === 'month' ? 52 / 12 : 52;
  const unit = state.settings.wagePeriod === 'week' ? '/wk' : state.settings.wagePeriod === 'month' ? '/mo' : '/yr';
  return formatMoney(state, weekly * mult) + unit;
}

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
  const L = leagueWeeks(state.nation);
  state.seasonWeeks = PRESEASON_WEEKS + L;
  state.week = 0;
  state.phase = 'season';
  const newId = () => state.nextId++;
  for (const g of state.groups) g.fixtures = makeFixtures(rng, g.clubIds, L, newId);

  const idx = squadIndex(state);
  setObjective(state, idx);

  // Season tickets are paid up front.
  const club = playerClub(state);
  const g = playerGroup(state);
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
  club.finances.lastWeek = {};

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
      const attendance = expectedAttendance(homeClub, g.tier, awayClub.reputation, price, formOf(f.home));
      const result = simulateMatch(rng, state.players, sideFor(state, f.home, homeSquad), sideFor(state, f.away, awaySquad), {
        fixtureId: f.id,
        groupId: g.id,
        week: state.week,
        attendance,
      });
      applyMatchToPlayers(rng, result, state.players, homeSquad, awaySquad);
      if (homeClub.isPlayer || awayClub.isPlayer) {
        // The physio shortens new injuries (the +1 covers this week's tick).
        for (const e of result.events) {
          const p = state.players[e.playerId];
          if (e.type === 'injury' && p.clubId === club.id) p.injuryWeeks = Math.max(1, Math.round((p.injuryWeeks - 1) * physioFactor(state))) + 1;
        }
      }
      f.played = true;
      f.homeGoals = result.homeGoals;
      f.awayGoals = result.awayGoals;
      updateClubAfterMatch(homeClub, result.homeGoals, result.awayGoals);
      updateClubAfterMatch(awayClub, result.awayGoals, result.homeGoals);

      if (homeClub.isPlayer) {
        const holders = seasonTicketHolders(homeClub);
        const walkUp = Math.max(0, attendance - holders);
        addMoney(homeClub, 'Matchday tickets', walkUp * price);
        addMoney(homeClub, 'Food and drink', attendance * FINANCE.foodPerFan);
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
  weeklyPlayerUpkeep(state, idx, rng);
  for (const line of scoutingWeek(state, rng, (p) => askingPrice(state, p), levelQuality(state) + 4)) addNews(state, 'Scout report', line, 'neutral');
  generateBids(state, rng);
  if (club.finances.balance < 0) {
    state.overdraftWeeks++;
    if (state.overdraftWeeks === EMBARGO_AFTER_WEEKS) addNews(state, 'Transfer embargo', 'After two months in the red, the league bans you from buying players until the balance is positive again. You can still sell.', 'bad');
  } else state.overdraftWeeks = 0;
  if (state.week > 0 && state.week % 8 === 0) refreshStaffMarket(state, rng);

  if (playerMatch) reportPlayerMatch(state, playerMatch);

  state.lastResults = groupResults;
  state.lastPlayerMatch = playerMatch;
  state.week++;
  state.rngState = rng.state;

  if (state.week >= state.seasonWeeks) endSeason(state);
  return { playerMatch, groupResults };
}

function updateClubAfterMatch(club: Club, scored: number, conceded: number): void {
  const win = scored > conceded;
  const loss = scored < conceded;
  club.fanMood = Math.max(5, Math.min(100, club.fanMood + (win ? 4 : loss ? -4 : 0)));
  club.fanbase = Math.round(club.fanbase * (win ? 1.0025 : loss ? 0.9985 : 1));
}

function weeklyFinances(state: GameState, club: Club, tier: number): void {
  const squad = squadOf(state, club.id);
  addMoney(club, 'Player wages', -squad.reduce((s, p) => s + p.wage, 0));
  addMoney(club, 'Manager wage', -state.managers[club.managerId].wage);
  addMoney(club, 'Club running costs', -Math.round(FINANCE.staffPerWeek[tier] * NATIONS[state.nation].money * 0.6));
  const staffWages = state.staff.reduce((sum, x) => sum + x.wage, 0);
  if (staffWages) addMoney(club, 'Staff wages', -staffWages);
  const scouting = state.scouting.assignments.reduce((sum, a) => sum + regionCost(state, a.region), 0);
  if (scouting) addMoney(club, 'Scouting', -scouting);
  addMoney(club, 'Stadium upkeep', -stadiumUpkeep(club));
  addMoney(club, 'TV money', tvPerWeek(tier, state.nation));
  addMoney(club, 'Sponsors', sponsorPerWeek(club, tier, state.nation));
  addMoney(club, 'Merchandise', Math.round(club.fanbase * FINANCE.merchPerFanPerWeek * (0.5 + club.fanMood / 100)));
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

function weeklyPlayerUpkeep(state: GameState, idx: Map<number, Player[]>, rng: Rng): void {
  const monthly = state.week > 0 && state.week % 4 === 0;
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
      const training = state.clubs[p.clubId]?.trainingGround ?? 5;
      const change = monthlyDevelopment(rng, p, training, p.clubId === club.id ? coachFactor(state, p.positions[0]) : 1);
      if (p.clubId === club.id && Math.round(p.rating) - Math.round(p.rating - change) >= 1 && change > 0.8) {
        improvements.push(`${fullName(p)} (+${Math.round(change)})`);
      }
    }
  }
  if (improvements.length) {
    addNews(state, 'Training report', `Players improving this month: ${improvements.slice(0, 5).join(', ')}.`, 'good');
  }
  // Chemistry-related morale: unhappy squad players lose morale slowly.
  for (const squad of idx.values()) {
    for (const p of squad) {
      if (p.recentStarts < 0.5 && p.expectedPlaytime > 0.6) p.morale = Math.max(5, p.morale - 1.5);
    }
  }
}

function reportPlayerMatch(state: GameState, m: MatchResult): void {
  const club = playerClub(state);
  const home = m.home === club.id;
  const us = home ? m.homeGoals : m.awayGoals;
  const them = home ? m.awayGoals : m.homeGoals;
  const opp = state.clubs[home ? m.away : m.home];
  const verb = us > them ? 'beat' : us < them ? 'lost to' : 'drew with';
  const score = `${us}-${them}`;
  const scorers = m.events
    .filter((e) => e.type === 'goal' && e.side === (home ? 'home' : 'away'))
    .map((e) => state.players[e.playerId].lastName);
  addNews(
    state,
    `${club.shortName} ${verb} ${opp.shortName} ${score}`,
    (home ? `At home in front of ${m.attendance.toLocaleString()} fans. ` : 'Away from home. ') + (scorers.length ? `Scorers: ${scorers.join(', ')}.` : ''),
    us > them ? 'good' : us < them ? 'bad' : 'neutral',
  );
  for (const e of m.events) {
    const p = state.players[e.playerId];
    if (p.clubId !== club.id) continue;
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

interface TierOutcome {
  tables: TableRow[][];
  promoted: number[];
  relegated: number[];
}

/** One-off or two-legged tie decided by a quick simulation (penalties if level). */
function playTie(state: GameState, rng: Rng, idx: Map<number, Player[]>, higherSeed: number, lowerSeed: number, legs: 1 | 2, neutral: boolean): { winner: number; text: string } {
  const side = (id: number) => sideFor(state, id, idx.get(id) ?? []);
  const meta = { fixtureId: 0, groupId: 'playoff', week: state.week, attendance: 0 };
  const name = (id: number) => state.clubs[id].shortName;
  if (legs === 1) {
    const r = simulateMatch(rng, state.players, side(higherSeed), side(lowerSeed), { ...meta, neutral });
    let winner = r.homeGoals > r.awayGoals ? higherSeed : r.awayGoals > r.homeGoals ? lowerSeed : 0;
    let pens = '';
    if (!winner) {
      winner = rng.chance(0.5) ? higherSeed : lowerSeed;
      pens = ` (${name(winner)} win on penalties)`;
    }
    return { winner, text: `${name(higherSeed)} ${r.homeGoals}-${r.awayGoals} ${name(lowerSeed)}${pens}` };
  }
  const first = simulateMatch(rng, state.players, side(lowerSeed), side(higherSeed), meta);
  const second = simulateMatch(rng, state.players, side(higherSeed), side(lowerSeed), meta);
  const aggHigh = first.awayGoals + second.homeGoals;
  const aggLow = first.homeGoals + second.awayGoals;
  let winner = aggHigh > aggLow ? higherSeed : aggLow > aggHigh ? lowerSeed : 0;
  let pens = '';
  if (!winner) {
    winner = rng.chance(0.5) ? higherSeed : lowerSeed;
    pens = `, ${name(winner)} win on penalties`;
  }
  return { winner, text: `${name(higherSeed)} v ${name(lowerSeed)}: ${aggHigh}-${aggLow} on aggregate${pens}` };
}

/** Single-elimination bracket; top seeds get byes when numbers need them. */
function knockout(state: GameState, rng: Rng, idx: Map<number, Player[]>, seeds: number[], legs: 1 | 2, finalLegs: 1 | 2, notes: string[]): number {
  let round = [...seeds];
  while (round.length > 1) {
    let size = 1;
    while (size < round.length) size *= 2;
    const byes = size - round.length;
    const next = round.slice(0, byes);
    const playing = round.slice(byes);
    const isFinal = round.length === 2;
    for (let i = 0; i < playing.length / 2; i++) {
      const hi = playing[i];
      const lo = playing[playing.length - 1 - i];
      const tie = playTie(state, rng, idx, hi, lo, isFinal ? finalLegs : legs, isFinal && finalLegs === 1);
      notes.push(`${isFinal ? 'Final' : 'Semi-final'}: ${tie.text}`);
      next.push(tie.winner);
    }
    // Keep the original seeding order for the next round.
    round = seeds.filter((s) => next.includes(s));
  }
  return round[0];
}

function ppg(r: TableRow): number {
  return r.points / Math.max(1, r.played);
}

export function endSeason(state: GameState): void {
  const rng = new Rng(state.rngState);
  const idx = squadIndex(state);
  const nation = NATIONS[state.nation];
  const names = clubNames(state);
  const club = playerClub(state);
  const pGroup = playerGroup(state);
  const outcomes: TierOutcome[] = [];
  const playoffNotes: Record<number, string[]> = {};

  // Final tables and direct movements.
  for (const rule of nation.tiers) {
    const groups = state.groups.filter((g) => g.tier === rule.tier);
    const tables = groups.map((g) => computeTable(g, names));
    const promoted: number[] = [];
    const relegated: number[] = [];
    if (rule.tier > 1) for (const t of tables) promoted.push(...t.slice(0, rule.upDirect).map((r) => r.clubId));
    if (rule.down > 0) {
      const all = tables.flatMap((t) => t.map((r, i) => ({ r, pos: i + 1 })));
      all.sort((a, b) => b.pos - a.pos || ppg(a.r) - ppg(b.r));
      relegated.push(...all.slice(0, rule.down).map((x) => x.r.clubId));
    }
    outcomes.push({ tables, promoted, relegated });
  }

  // Promotion playoffs and relegation playoffs against the tier above.
  for (const rule of nation.tiers) {
    const out = outcomes[rule.tier - 1];
    const notes: string[] = (playoffNotes[rule.tier] = []);
    let playoffWinners: number[] = [];
    if (rule.playoff) {
      const { from, to, winners, legs, finalLegs } = rule.playoff;
      const entrants = out.tables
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
      playoffWinners = brackets.map((b) => knockout(state, rng, idx, b, legs, finalLegs, notes));
      for (const w of playoffWinners) notes.push(`${names[w]} win the playoff`);
      if (!rule.vsUpper || rule.vsUpper.lowerPos !== undefined) out.promoted.push(...playoffWinners);
    }
    if (rule.vsUpper && rule.tier > 1) {
      const upper = outcomes[rule.tier - 2];
      const defender = upper.tables[0][rule.vsUpper.upperPos - 1]?.clubId;
      const challenger = rule.vsUpper.lowerPos !== undefined ? out.tables[0][rule.vsUpper.lowerPos - 1]?.clubId : playoffWinners[0];
      if (defender !== undefined && challenger !== undefined) {
        const tie = playTie(state, rng, idx, defender, challenger, rule.vsUpper.legs, false);
        const upperNotes = (playoffNotes[rule.tier - 1] ??= []);
        const line = `Promotion/relegation playoff: ${tie.text}`;
        notes.push(line);
        upperNotes.push(line);
        if (tie.winner === challenger) {
          out.promoted.push(challenger);
          upper.relegated.push(defender);
          notes.push(`${names[challenger]} go up, ${names[defender]} go down`);
        } else {
          notes.push(`${names[defender]} stay up`);
        }
      }
    }
  }

  // Player club summary before anything moves.
  const pTierIdx = pGroup.tier - 1;
  const pTable = computeTable(pGroup, names);
  const position = pTable.findIndex((r) => r.clubId === club.id) + 1;
  const promotedNow = outcomes[pTierIdx].promoted.includes(club.id);
  const relegatedNow = outcomes[pTierIdx].relegated.includes(club.id);
  const champions = pGroup.tier === 1 && position === 1;
  let achieved: number = levelForPosition(state, pGroup.tier, pGroup.clubIds.length, position);
  if (promotedNow) achieved = 4;
  if (relegatedNow) achieved = -1;
  const met = achieved >= state.objective;
  const oneBelow = achieved === state.objective - 1;

  // Money, trust and fans.
  const prize = prizeMoney(pGroup.tier, position, pGroup.clubIds.length, state.nation);
  addMoney(club, 'Prize money', prize);
  if (promotedNow) addMoney(club, 'Prize money', Math.round(FINANCE.promotionBonus[pGroup.tier] * nation.money));
  state.boardTrust = Math.max(0, Math.min(100, state.boardTrust + (met ? (achieved > state.objective ? 15 : 10) : oneBelow ? 0 : -12)));
  club.fanMood = Math.max(5, Math.min(100, club.fanMood + (promotedNow ? 20 : relegatedNow ? -20 : met ? 5 : -5)));
  club.fanbase = Math.round(club.fanbase * (promotedNow ? 1.15 : relegatedNow ? 0.9 : champions ? 1.2 : met ? 1.03 : 0.99));

  // Reputation for every club follows tier and finish.
  for (const rule of nation.tiers) {
    const out = outcomes[rule.tier - 1];
    for (const t of out.tables) {
      t.forEach((row, i) => {
        const c = state.clubs[row.clubId];
        const target = [0, 80, 62, 47, 35, 24][rule.tier] + ((t.length / 2 - (i + 1)) / t.length) * 10;
        c.reputation = Math.round(c.reputation * 0.7 + target * 0.3);
        c.history.push({ season: state.season, tier: rule.tier, position: i + 1, group: state.groups.find((g) => g.clubIds.includes(row.clubId))!.name });
      });
    }
  }

  // Movement lines for the summary.
  const movements: string[] = [];
  for (const rule of nation.tiers) {
    const out = outcomes[rule.tier - 1];
    if (out.promoted.length) movements.push(`Up from the ${rule.name}: ${out.promoted.map((id) => names[id]).join(', ')}`);
    if (out.relegated.length) movements.push(`Down from the ${rule.name}: ${out.relegated.map((id) => names[id]).join(', ')}`);
  }
  const tier1Champion = outcomes[0].tables[0][0].clubId;

  // Work out next season's groups. They are applied when the next season starts,
  // so the final tables stay readable on the season-end screen.
  const pending: Record<string, number[]> = {};
  for (const rule of nation.tiers) {
    const out = outcomes[rule.tier - 1];
    const leaving = new Set([...out.promoted, ...out.relegated]);
    const arriving = [
      ...(rule.tier > 1 ? outcomes[rule.tier - 2].relegated : []),
      ...(rule.tier < 5 ? outcomes[rule.tier].promoted : []),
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

  const newGroup = state.groups.find((g) => pending[g.id].includes(club.id))!;
  const summary: SeasonSummary = {
    season: state.season,
    tier: pGroup.tier,
    groupName: pGroup.name,
    position,
    outcome: champions ? 'champions' : promotedNow ? 'promoted' : relegatedNow ? 'relegated' : 'stayed',
    objective: objectiveLabel(state, state.objective, pGroup.tier),
    objectiveMet: met,
    playoffNotes: [...(playoffNotes[pGroup.tier] ?? []), ...(pGroup.tier < 5 ? playoffNotes[pGroup.tier + 1] ?? [] : [])].filter((v, i, a) => a.indexOf(v) === i),
    movements,
  };
  state.lastSeasonSummary = summary;
  state.phase = 'seasonEnd';

  const headline = champions
    ? `${club.name} are champions!`
    : promotedNow
      ? `Promoted! ${club.name} go up to the ${newGroup.name}`
      : relegatedNow
        ? `Relegated: ${club.name} drop to the ${newGroup.name}`
        : `${club.name} finish ${ordinal(position)} in the ${pGroup.name}`;
  addNews(state, headline, `Prize money: ${formatMoney(state, prize)}. Board target was "${summary.objective}": ${met ? 'met' : oneBelow ? 'just missed, the board understands' : 'missed'}.`, promotedNow || champions ? 'good' : relegatedNow ? 'bad' : 'neutral');
  if (!champions) addNews(state, `${names[tier1Champion]} win the ${nation.tiers[0].name}`, 'The national champions are crowned.', 'neutral');

  club.finances.history.push({
    season: state.season,
    income: Object.values(club.finances.season).filter((v) => v > 0).reduce((a, b) => a + b, 0),
    spend: Object.values(club.finances.season).filter((v) => v < 0).reduce((a, b) => a + b, 0),
    balance: club.finances.balance,
  });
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
  const rng = new Rng(state.rngState);
  const club = playerClub(state);
  const newId = () => state.nextId++;

  if (state.pendingGroups) {
    for (const g of state.groups) if (state.pendingGroups[g.id]) g.clubIds = state.pendingGroups[g.id];
    state.pendingGroups = null;
  }

  // Contracts run down. Your players leave for free when theirs ends.
  const leaving: string[] = [];
  for (const p of Object.values(state.players)) {
    if (p.clubId === 0 && !p.abroadClub) continue;
    p.contractYears--;
    if (p.contractYears > 0) continue;
    if (p.clubId === club.id) {
      leaving.push(fullName(p));
      p.clubId = 0;
      p.sellOnPct = undefined;
      p.releaseClause = undefined;
    } else p.contractYears = rng.int(1, 4);
  }
  if (leaving.length) addNews(state, 'Contracts expired', `Leaving on a free: ${leaving.join(', ')}.`, 'bad');
  state.incomingBids = [];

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
        // Youth intake: 3 to 6 youngsters, better with a bigger academy.
        const intake = Math.min(6, 3 + Math.floor(c.academy / 4));
        const hoy = bestStars(state, 'Head of Youth');
        const names: string[] = [];
        for (let i = 0; i < intake; i++) {
          const p = createPlayer(rng, {
            id: newId(), clubId: id, nation: state.nation, position: positionToFill(squad, rng), age: rng.int(16, 18),
            rating: tierQuality - 14 + c.academy * 0.8 + hoy,
          });
          p.potential = Math.min(95, p.rating + rng.range(8, 22) + c.academy * 1.2 + hoy * 2.5 + (rng.chance(0.04 + hoy * 0.01) ? 15 : 0));
          p.contractYears = 3;
          p.wage = Math.round(wageFor(p.rating) * 0.6);
          state.players[p.id] = p;
          squad.push(p);
          names.push(`${fullName(p)} (${p.positions[0]})`);
        }
        addNews(state, 'Youth intake arrives', `The academy promotes ${names.join(', ')}.`, 'good');
        // Keep at least the minimum squad size.
        while (squad.length < SQUAD.minSize) {
          const p = createPlayer(rng, { id: newId(), clubId: id, nation: state.nation, position: positionToFill(squad, rng), rating: tierQuality - 6 });
          state.players[p.id] = p;
          squad.push(p);
        }
        setExpectations(squad);
        continue;
      }
      // AI clubs: replace their weakest players with signings at their new level.
      squad.sort((a, b) => a.rating - b.rating);
      const replace = Math.max(0, Math.min(5, squad.length - 16));
      for (let i = 0; i < replace; i++) {
        const out = squad[i];
        if (out.rating < tierQuality - 2 || rng.chance(0.3)) delete state.players[out.id];
      }
      const kept = squad.filter((p) => state.players[p.id]);
      while (kept.length < SQUAD.size) {
        const young = rng.chance(0.3);
        const p = createPlayer(rng, {
          id: newId(), clubId: id, nation: state.nation, position: positionToFill(kept, rng),
          rating: tierQuality + rng.normal() * TIER_SPREAD * 0.5 - (young ? 6 : 0), age: young ? rng.int(17, 20) : undefined,
        });
        state.players[p.id] = p;
        kept.push(p);
      }
      setExpectations(kept);
      // Old managers retire.
      const m = state.managers[c.managerId];
      if (m.age > 66) {
        const mid = newId();
        state.managers[mid] = createManager(rng, mid, state.nation, tierQuality + rng.normal() * 6);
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
  topUpPools(state, rng);
  refreshStaffMarket(state, rng);
  state.rngState = rng.state;
  startSeason(state);
  const ending = squadOf(state, club.id).filter((p) => p.contractYears === 1);
  if (ending.length) addNews(state, 'Contracts ending this season', `${ending.map(fullName).join(', ')} will leave for free next summer unless they sign new deals. Offer one from their player card.`, 'neutral');
}

/** Bring saves from older versions up to date. */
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
  return state;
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
