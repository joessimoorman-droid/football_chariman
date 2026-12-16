import { CUPS, FINANCE, TIER_QUALITY } from './config';
import { addMoney, defaultTicketPrice, expectedAttendance, formatMoney } from './finance';
import { computeTable, PRESEASON_WEEKS } from './league';
import { applyMatchToPlayers, prepareSide, simulateMatch, type Side } from './match';
import { noteStints } from './playerHistory';
import { leagueWeeks, NATIONS, NATION_IDS } from './nations';
import { clubName, shortName, townName } from './names';
import { realClubs } from './realClubs';
import { worldNames } from './nameRegistry';
import { createSquad } from './players';
import { Rng } from './rng';
import { physioFactor } from './staff';
import { demandMultiplier, foodPerFanMultiplier, pitchHomeBonus, pitchInjuryFactor, ticketMultiplier } from './stadium';
import { trackLoanMatch } from './loanOut';
import type {
  Club, ContinentalCup, Cup, CupRound, CupTie, Fixture, GameState, MatchResult, NationId, Player, TableRow,
} from './types';
import { BADGE_ICONS, BADGE_SHAPES, createManager, emptyFinances, KIT_COLOURS } from './worldgen';
import { addNews, playOffseasonMatch, reportPlayerMatch, sideFor, squadIndex, updateClubAfterMatch, type WeekReport } from './engine';
import { continentalStepWeek, offWeek, stillInContinental } from './offseason';

// Two cups, following the game design doc.
//
// The domestic cup: tier 5 clubs play round 1, and every later round adds the
// next tier up (tier 4 in round 2, tier 3 in round 3 and so on) until there is
// a winner. Every round is a random draw of one-off ties, played midweek
// during the league season; an odd club out gets a bye. Prize money per round.
//
// The Continental Champions Cup: the top 2 of each of the 8 nations' top tiers
// go straight into the groups, and places 3 to 6 play a two-legged qualifying
// round for the other 16 places. Then 8 groups of 4, two-legged knockout
// rounds and a one-off final. It is played after the league season ends and
// finished before the next one starts. Only the player's nation is simulated
// in full, so the other nations' clubs are generated for each edition.
// Winning it wins the game.

export const CONTINENTAL_NAME = 'Continental Champions Cup';
const GROUP_LETTERS = 'ABCDEFGH';
export const KO_NAMES = ['Qualifying round', 'Last 16', 'Quarter-finals', 'Semi-finals', 'Final'];
const ORDINAL_ROUNDS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];

/** Continental matchdays: qualifying (2 legs), groups (6), last 16, quarter-finals and semi-finals (2 legs each), final. */
const KO_STEPS = [[0, 1], [8, 9], [10, 11], [12, 13], [14]];
const GROUP_STEPS = [2, 3, 4, 5, 6, 7];
export const CONTINENTAL_STEPS = 15;

// ---------- lookups ----------

/** A club from the national leagues or from abroad in the continental cup. */
export function anyClub(state: GameState, id: number): Club {
  return state.clubs[id] ?? state.continental?.foreignClubs[id];
}

export function anyPlayer(state: GameState, id: number): Player | undefined {
  return state.players[id] ?? state.continental?.foreignPlayers[id];
}

export function isForeign(state: GameState, id: number): boolean {
  return !state.clubs[id] && !!state.continental?.foreignClubs[id];
}

/** Nation code of a continental entrant (the home nation for domestic clubs). */
export function nationOf(state: GameState, id: number): string {
  return state.continental?.nationOf[id] ?? state.nation;
}

function foreignSquad(cc: ContinentalCup, clubId: number): Player[] {
  return Object.values(cc.foreignPlayers).filter((p) => p.clubId === clubId);
}

/** The side a club puts out, for any club in any competition. */
export function anySide(state: GameState, id: number, idx?: Map<number, Player[]>): Side {
  const cc = state.continental;
  const foreign = cc?.foreignClubs[id];
  if (cc && foreign) return prepareSide(foreign, cc.foreignManagers[foreign.managerId], foreignSquad(cc, id));
  return sideFor(state, id, idx?.get(id));
}

function tierOf(state: GameState, id: number): number {
  return state.groups.find((g) => g.clubIds.includes(id))?.tier ?? 0;
}

function lastLeagueWeek(state: GameState): number {
  return PRESEASON_WEEKS + leagueWeeks(state.nation) - 1;
}

/** Weeks at the given shares of [from, to], kept in order. */
function spread(from: number, to: number, shares: number[]): number[] {
  const out: number[] = [];
  let prev = from - 1;
  for (const s of shares) {
    const w = Math.min(to, Math.max(prev + 1, Math.round(from + s * (to - from))));
    out.push(w);
    prev = w;
  }
  return out;
}

const COUNTRY: Record<string, string> = Object.fromEntries(NATION_IDS.map((n) => [n, NATIONS[n].name]));
export function countryName(code: string): string {
  return COUNTRY[code] ?? code;
}

export function seasonLabel(season: number): string {
  return `${season}/${String(season + 1).slice(2)}`;
}

// ---------- the domestic cup ----------

function clubsOfTier(state: GameState, tier: number): number[] {
  return state.groups.filter((g) => g.tier === tier).flatMap((g) => g.clubIds);
}

/** Clubs entering in each round: tier 5 in round 1, tier 4 in round 2, ... tier 1 in round 5. */
function tierEntrants(state: GameState, roundIndex: number): number[] {
  const tier = 5 - roundIndex;
  return tier >= 1 ? clubsOfTier(state, tier) : [];
}

/** How many clubs are in each round. One club gets a bye when a round has an odd number. */
function domesticRoundSizes(state: GameState): number[] {
  const sizes: number[] = [];
  let left = 0;
  for (let i = 0; ; i++) {
    const n = left + tierEntrants(state, i).length;
    if (n <= 1 && i >= 4) break;
    sizes.push(n);
    left = Math.ceil(n / 2);
  }
  return sizes;
}

function domesticRoundNames(sizes: number[]): string[] {
  return sizes.map((n, i) => {
    if (i < 5) return `${ORDINAL_ROUNDS[i]} round`;
    if (n === 2) return 'Final';
    if (n <= 4) return 'Semi-finals';
    if (n <= 8) return 'Quarter-finals';
    return `${ORDINAL_ROUNDS[i] ?? `Round ${i + 1}`} round`;
  });
}

/**
 * Draw this season's domestic cup. fromWeek is the first week a round may be
 * played; saves from before the cups start one part-way through a season
 * when enough weeks are left.
 */
export function setupCups(state: GameState, rng: Rng, fromWeek = PRESEASON_WEEKS): void {
  const to = lastLeagueWeek(state);
  const sizes = domesticRoundSizes(state);
  state.cup = null;
  if (to - fromWeek + 1 < sizes.length + 1) return;
  const shares = sizes.map((_, i) => 0.04 + (0.89 * i) / Math.max(1, sizes.length - 1));
  const weeks = spread(fromWeek, to, shares);
  const cup: Cup = {
    name: NATIONS[state.nation].cupName,
    season: state.season,
    schedule: weeks.map((w) => [w]),
    roundNames: domesticRoundNames(sizes),
    rounds: [],
    entrants: [1, 2, 3, 4, 5].flatMap((t) => clubsOfTier(state, t)),
    tiered: true,
  };
  state.cup = cup;
  drawDomesticRound(state, rng, cup, tierEntrants(state, 0));
  const enters = 5 - tierOf(state, state.playerClubId);
  if (enters === 0) drawNews(state, cup);
  else
    addNews(
      state,
      `${cup.name} begins`,
      `The cup starts with the ${NATIONS[state.nation].tiers[4].name} clubs. ${playerClubShort(state)} come in at the ${cup.roundNames[enters]}, in week ${cup.schedule[enters][0] + 1}.`,
      'neutral',
    );
}

function playerClubShort(state: GameState): string {
  return state.clubs[state.playerClubId].shortName;
}

/** Random draw of one-off ties; the club from the lower tier plays at home, and the final is at a neutral ground. */
function drawDomesticRound(state: GameState, rng: Rng, cup: Cup, playing: number[]): void {
  const index = cup.rounds.length;
  const final = playing.length === 2;
  const pool = rng.shuffle([...playing]);
  const byes = pool.length % 2 === 1 ? [pool.pop()!] : [];
  const ties: CupTie[] = [];
  for (let i = 0; i + 1 < pool.length; i += 2) {
    let home = pool[i];
    let away = pool[i + 1];
    if (!final && tierOf(state, away) > tierOf(state, home)) [home, away] = [away, home];
    ties.push({ id: state.nextId++, home, away, legs: [], twoLegs: false, neutral: final || undefined });
  }
  const weeks = cup.schedule[index] ?? [cup.schedule[cup.schedule.length - 1][0]];
  cup.rounds.push({ name: cup.roundNames[index] ?? `Round ${index + 1}`, weeks, ties, byes });
}

function drawNews(state: GameState, cup: Cup): void {
  const me = state.playerClubId;
  const r = cup.rounds[cup.rounds.length - 1];
  const t = playerTieIn(r, me);
  if (t) {
    const opp = anyClub(state, t.home === me ? t.away : t.home);
    const where = t.neutral ? `against ${opp.name} at a neutral ground` : t.home === me ? `at home to ${opp.name}` : `away at ${opp.name}`;
    addNews(state, `${cup.name} draw`, `${r.name}: ${where} in week ${r.weeks[0] + 1}.`, 'neutral');
  } else if (r.byes.includes(me)) {
    addNews(state, `${cup.name} draw`, `${playerClubShort(state)} are the club left over in the ${r.name} draw and go straight through to the next round.`, 'good');
  }
}

function afterDomesticRound(state: GameState, rng: Rng, cup: Cup): void {
  const index = cup.rounds.length - 1;
  const round = cup.rounds[index];
  const roundsAfter = cup.roundNames.length - 1 - index;
  const me = state.playerClubId;
  const club = state.clubs[me];
  const mine = playerTieIn(round, me);
  if (mine?.winner === me) {
    const table = CUPS.domesticWinPrize;
    const prize = Math.round((table[roundsAfter] ?? table[table.length - 1]) * NATIONS[state.nation].money);
    addMoney(club, 'Prize money', prize);
    if (roundsAfter > 0) addNews(state, `Through to the ${cup.roundNames[index + 1]}`, `${club.shortName} earn ${formatMoney(state, prize)} in ${cup.name} prize money.`, 'good');
    else {
      addNews(state, `${club.name} win the ${cup.name}!`, `The trophy is yours, along with ${formatMoney(state, prize)} in prize money. The town is celebrating.`, 'good');
      state.trophies.push(`${cup.name} winners, ${seasonLabel(state.season)}`);
      club.fanMood = Math.min(100, club.fanMood + 15);
      club.fanbase = Math.round(club.fanbase * 1.05);
      club.reputation = Math.min(100, club.reputation + 3);
      state.boardTrust = Math.min(100, state.boardTrust + 10);
    }
  } else if (mine) {
    club.fanMood = Math.max(5, club.fanMood - 2);
  }
  const winners = [...round.byes, ...round.ties.map((t) => t.winner!)];
  const joining = cup.tiered ? tierEntrants(state, index + 1) : [];
  if (winners.length + joining.length <= 1) {
    cup.winner = winners[0];
    if (cup.winner !== me && round.ties[0]) addNews(state, `${anyClub(state, cup.winner).name} win the ${cup.name}`, tieLine(state, round.ties[0]), 'neutral');
    return;
  }
  drawDomesticRound(state, rng, cup, [...winners, ...joining]);
  drawNews(state, cup);
}

// ---------- the player's cup matches ----------

export interface CupMatch {
  competition: 'cup' | 'continental' | 'playoff';
  /** e.g. "Association Challenge Cup, Third round" */
  label: string;
  /** Short name for lists: "Cup" or "CCC". */
  short: string;
  round: string;
  /** League week for the domestic cup, matchday (0-based) for the continental cup. */
  week: number;
  /** "Week 12" or "Matchday 3". */
  when: string;
  home: number;
  away: number;
  neutral: boolean;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  /** Extra line such as the aggregate or penalties. */
  note?: string;
}

function playerTieIn(round: CupRound | undefined, clubId: number): CupTie | undefined {
  return round?.ties.find((t) => t.home === clubId || t.away === clubId);
}

/** The domestic cup ties of a club this season drawn so far, in week order. */
export function cupMatchesFor(state: GameState, clubId = state.playerClubId): CupMatch[] {
  const out: CupMatch[] = [];
  const cup = state.cup;
  if (cup) {
    for (const r of cup.rounds) {
      const t = playerTieIn(r, clubId);
      if (t) out.push(...tieMatches(state, t, r, 'cup', cup.name, 'Cup'));
    }
  }
  return out.sort((a, b) => a.week - b.week);
}

/** A club's matches in the latest Continental Champions Cup, in matchday order. */
export function continentalMatchesFor(state: GameState, clubId = state.playerClubId): CupMatch[] {
  const out: CupMatch[] = [];
  const cc = state.continental;
  if (!cc) return out;
  const g = cc.groups.find((x) => x.clubIds.includes(clubId));
  if (g) {
    for (const f of g.fixtures) {
      if (f.home !== clubId && f.away !== clubId) continue;
      const game = g.fixtures.filter((x) => x.week <= f.week && (x.home === clubId || x.away === clubId)).length;
      out.push({
        competition: 'continental', label: `${cc.name}, ${g.name}`, short: 'CCC', round: `${g.name}, game ${game} of 6`, week: f.week, when: `Matchday ${f.week + 1}`,
        home: f.home, away: f.away, neutral: false, played: f.played, homeGoals: f.homeGoals, awayGoals: f.awayGoals,
      });
    }
  }
  for (const r of cc.knockout) {
    const t = playerTieIn(r, clubId);
    if (t) out.push(...tieMatches(state, t, r, 'continental', cc.name, 'CCC'));
  }
  return out.sort((a, b) => a.week - b.week);
}

export function tieMatches(state: GameState, t: CupTie, r: CupRound, competition: CupMatch['competition'], name: string, short: string): CupMatch[] {
  return r.weeks.map((week, leg) => {
    const played = t.legs.length > leg;
    const [h, a] = leg === 0 ? [t.home, t.away] : [t.away, t.home];
    const goals = played ? (leg === 0 ? t.legs[0] : [t.legs[1][1], t.legs[1][0]]) : undefined;
    const round = t.twoLegs ? `${r.name}, ${leg === 0 ? 'first' : 'second'} leg` : r.name;
    let note: string | undefined;
    if (played && leg === t.legs.length - 1 && t.winner !== undefined) note = tieNote(state, t);
    else if (!played && t.gateShare !== undefined) note = `Moved to ${anyClub(state, t.home).shortName}'s ground, gate split 50/50`;
    return {
      competition, label: `${name}, ${round}`, short, round, week, when: competition === 'cup' ? `Week ${week + 1}` : `Matchday ${week + 1}`,
      home: h, away: a, neutral: !!t.neutral, played, homeGoals: goals?.[0], awayGoals: goals?.[1], note,
    };
  });
}

/** "Rivertown win 3-2 on aggregate" or "Rivertown win 4-3 on penalties". */
export function tieNote(state: GameState, t: CupTie): string | undefined {
  if (t.winner === undefined) return undefined;
  const w = anyClub(state, t.winner).shortName;
  if (t.pens) return `${w} win ${t.pens} on penalties`;
  if (t.twoLegs) {
    const [h, a] = aggregate(t);
    return `${w} win ${Math.max(h, a)}-${Math.min(h, a)} on aggregate`;
  }
  return undefined;
}

export function aggregate(t: CupTie): [number, number] {
  return t.legs.reduce<[number, number]>((s, l) => [s[0] + l[0], s[1] + l[1]], [0, 0]);
}

/** The player's domestic cup tie this week that has not been played yet. */
export function cupMatchThisWeek(state: GameState): CupMatch | undefined {
  if (state.phase !== 'season') return undefined;
  return cupMatchesFor(state).find((m) => m.week === state.week && !m.played);
}

export function nextCupMatch(state: GameState): CupMatch | undefined {
  if (state.phase !== 'season') return undefined;
  return cupMatchesFor(state).find((m) => !m.played && m.week >= state.week);
}

/** The Continental Champions Cup after the season just ended, while the player's club is still in it. */
export function continentalRunning(state: GameState): boolean {
  const cc = state.continental;
  return !!cc && state.phase === 'seasonEnd' && cc.season === state.season && stillInContinental(cc, state.playerClubId);
}

/** The player's continental match in this off-season week, played at the next Continue. */
export function continentalMatchNow(state: GameState): CupMatch | undefined {
  if (!continentalRunning(state)) return undefined;
  const week = offWeek(state);
  return continentalMatchesFor(state).find((m) => !m.played && m.week >= state.continental!.step && continentalStepWeek(m.week) === week);
}

/** One line on where the player's club stands in a cup. */
export function cupStatus(state: GameState, competition: 'cup' | 'continental'): string {
  const id = state.playerClubId;
  if (competition === 'cup') {
    const cup = state.cup;
    if (!cup) return 'The cup starts next season.';
    if (cup.winner === id) return 'Winners!';
    const out = exitRound(cup.rounds, id);
    if (out) return exitText(state, out);
    if (!cup.entrants.includes(id)) return 'Not taking part.';
    const last = cup.rounds[cup.rounds.length - 1];
    const inYet = cup.rounds.some((r) => r.byes.includes(id) || playerTieIn(r, id));
    if (!inYet) {
      const enters = cup.tiered ? Math.max(cup.rounds.length, 5 - tierOf(state, id)) : 0;
      return `Comes in at the ${cup.roundNames[enters]}, week ${cup.schedule[enters][0] + 1}.`;
    }
    if (last.byes.includes(id)) return `Bye in the ${last.name}: straight into the ${cup.roundNames[cup.rounds.length] ?? 'next round'}.`;
    const t = playerTieIn(last, id);
    if (t && t.winner === undefined) return `Still in: ${last.name}, week ${last.weeks[t.legs.length] + 1}.`;
    return `Into the ${cup.roundNames[cup.rounds.length] ?? 'next round'}.`;
  }
  const cc = state.continental;
  if (!cc) return 'The first edition is played after this season.';
  if (!cc.nationOf[id]) {
    const p = continentalPlaces()[state.nation];
    return `Not qualified. Finish in the top ${p.direct + p.qualifying} of the top tier to get in.`;
  }
  if (cc.winner === id) return 'Champions of the continent!';
  const out = exitRound(cc.knockout, id);
  if (out) return exitText(state, out);
  const g = cc.groups.find((x) => x.clubIds.includes(id));
  if (!g) {
    const t = playerTieIn(cc.knockout[0], id);
    return t ? `Qualifying round against ${anyClub(state, t.home === id ? t.away : t.home).name}.` : 'Straight into the group stage, after the qualifying round.';
  }
  const groupDone = g.fixtures.every((f) => f.played);
  const pos = computeTable(g).findIndex((r) => r.clubId === id) + 1;
  if (groupDone && pos > 2) return `Out: finished ${pos === 3 ? 'third' : 'fourth'} in ${g.name}.`;
  const last = cc.knockout[cc.knockout.length - 1];
  if (groupDone && last && playerTieIn(last, id)) return `Still in: ${last.name}.`;
  return `${g.name}: ${['1st', '2nd', '3rd', '4th'][pos - 1]} so far.`;
}

function exitText(state: GameState, out: { round: CupRound; by: number }): string {
  const by = anyClub(state, out.by).name;
  return out.round.name === 'Final' ? `Runners-up, beaten by ${by} in the final.` : `Knocked out in the ${out.round.name} by ${by}.`;
}

function exitRound(rounds: CupRound[], id: number): { round: CupRound; by: number } | undefined {
  for (const r of rounds) {
    const t = playerTieIn(r, id);
    if (t && t.winner !== undefined && t.winner !== id) return { round: r, by: t.winner };
  }
  return undefined;
}

// ---------- moving a home tie to the bigger ground ----------

/** Half the gate goes to the club that gave up its home tie. */
export const GATE_SHARE = 0.5;

export interface BigStadiumOffer {
  tie: CupTie;
  round: CupRound;
  opponent: Club;
  week: number;
  /** Our share of the gate if the crowd turns out as expected. */
  estimate: number;
}

/** Ticket price and crowd for a cup tie at a domestic computer club's ground. */
function aiCupGate(state: GameState, home: Club, away: Club): { crowd: number; price: number } {
  const tier = tierOf(state, home.id) || 1;
  const price = defaultTicketPrice(tier);
  return { crowd: expectedAttendance(home, tier, away.reputation, price, 0.5, CUPS.crowdBoost), price };
}

/**
 * The player's next domestic cup home tie against a club with more fans than
 * the player's ground has seats, not offered yet. The chairman may move it to
 * the opponent's ground for half the gate.
 */
export function bigStadiumOffer(state: GameState): BigStadiumOffer | undefined {
  const cup = state.cup;
  if (!cup || cup.winner !== undefined || state.phase !== 'season') return undefined;
  const round = cup.rounds[cup.rounds.length - 1];
  const me = state.playerClubId;
  const tie = round?.ties.find((t) => t.home === me);
  if (!tie || tie.neutral || tie.moveOffered || tie.gateShare !== undefined || tie.legs.length > 0 || tie.twoLegs) return undefined;
  // Ties this week are played before the chairman could answer.
  if (round.weeks[0] <= state.week) return undefined;
  const opponent = state.clubs[tie.away];
  const club = state.clubs[me];
  if (!opponent || opponent.fanbase <= club.stadiumCapacity) return undefined;
  const { crowd, price } = aiCupGate(state, opponent, club);
  return { tie, round, opponent, week: round.weeks[0], estimate: Math.round(crowd * price * GATE_SHARE) };
}

/** Play the tie at the opponent's ground: they become the home side, we get half the gate. */
export function moveTieToBigStadium(state: GameState, tieId: number): boolean {
  const cup = state.cup;
  const round = cup?.rounds[cup.rounds.length - 1];
  const tie = round?.ties.find((t) => t.id === tieId);
  const me = state.playerClubId;
  if (!tie || tie.home !== me || tie.legs.length > 0 || tie.neutral) return false;
  tie.home = tie.away;
  tie.away = me;
  tie.gateShare = me;
  return true;
}

/** Finds a tie of the current domestic cup round by id. */
export function currentCupTie(state: GameState, tieId: number): CupTie | undefined {
  const cup = state.cup;
  return cup?.rounds[cup.rounds.length - 1]?.ties.find((t) => t.id === tieId);
}

// ---------- playing ties ----------

export interface CupWeek {
  playerMatch: MatchResult | null;
  /** Results from the same round, the player's tie first. */
  results: MatchResult[];
}

/**
 * Plays the domestic cup ties due this week. Safe to call more than once a
 * week: ties already played are skipped.
 */
export function playCupTies(state: GameState, rng: Rng, idx: Map<number, Player[]>): CupWeek {
  const week: CupWeek = { playerMatch: null, results: [] };
  const played = new Set<number>();
  const cup = state.cup;
  if (cup && cup.winner === undefined) {
    const round = cup.rounds[cup.rounds.length - 1];
    const res = playRound(state, rng, idx, round, cup.name, 'DC', state.week, played);
    week.playerMatch = res.playerMatch;
    if (res.finished && res.results.length) afterDomesticRound(state, rng, cup);
    week.results = shortList(state, res.results, week.playerMatch);
  }
  // A few days between the midweek tie and the weekend.
  for (const id of played) for (const p of idx.get(id) ?? []) p.fitness = Math.min(100, p.fitness + CUPS.midweekRecovery);
  return week;
}

/** Keep the player's match in full and the rest light; long rounds are cut to the biggest clubs. */
function shortList(state: GameState, results: MatchResult[], mine: MatchResult | null): MatchResult[] {
  const rank = (r: MatchResult) => (r === mine ? -1 : Math.min(tierOf(state, r.home) || 0, tierOf(state, r.away) || 0));
  return [...results]
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 24)
    .map((r) => (r === mine ? r : { ...r, events: r.events.filter((e) => e.type === 'goal'), minutes: undefined }));
}

export function playRound(
  state: GameState, rng: Rng, idx: Map<number, Player[]>, round: CupRound, name: string, tag: string, now: number, played: Set<number>,
): { results: MatchResult[]; playerMatch: MatchResult | null; finished: boolean } {
  const results: MatchResult[] = [];
  let playerMatch: MatchResult | null = null;
  const leg = round.weeks.indexOf(now);
  if (leg < 0) return { results, playerMatch, finished: false };
  for (const t of round.ties) {
    if (t.legs.length !== leg) continue;
    const [h, a] = leg === 0 ? [t.home, t.away] : [t.away, t.home];
    const final = round.name === 'Final';
    const r = playMatch(state, rng, idx, h, a, t.id * 10 + leg, final ? `${tag}-final` : tag, !!t.neutral, played, t.gateShare);
    t.legs.push(leg === 0 ? [r.homeGoals, r.awayGoals] : [r.awayGoals, r.homeGoals]);
    if (t.legs.length === round.weeks.length) decideTie(rng, t);
    results.push(r);
    if (r.home === state.playerClubId || r.away === state.playerClubId) {
      playerMatch = r;
      reportCupMatch(state, r, `${name} ${round.name}`, !!t.neutral, t);
    }
  }
  const finished = round.ties.every((t) => t.winner !== undefined);
  return { results, playerMatch, finished };
}

function decideTie(rng: Rng, t: CupTie): void {
  const [h, a] = aggregate(t);
  if (h !== a) {
    t.winner = h > a ? t.home : t.away;
    return;
  }
  t.winner = rng.chance(0.5) ? t.home : t.away;
  const lose = rng.int(2, 4);
  t.pens = rng.chance(0.15) ? `${lose + 3}-${lose + 2}` : `${lose + 1}-${lose}`;
}

function cupAttendance(state: GameState, rng: Rng, home: Club, away: Club, neutral: boolean): number {
  if (neutral) return Math.round(Math.max(home.stadiumCapacity, away.stadiumCapacity, 30_000) * rng.range(0.85, 0.95));
  if (!state.clubs[home.id]) return Math.round(home.stadiumCapacity * 0.9);
  const tier = tierOf(state, home.id) || 1;
  const price = home.isPlayer ? home.finances.ticketPrice : defaultTicketPrice(tier);
  const demand = (home.isPlayer ? demandMultiplier(state.stadium) : 1) * CUPS.crowdBoost;
  return expectedAttendance(home, tier, away.reputation, price, 0.5, demand);
}

function playMatch(
  state: GameState, rng: Rng, idx: Map<number, Player[]>, homeId: number, awayId: number, fixtureId: number, groupId: string, neutral: boolean,
  played: Set<number>, gateShareTo?: number,
): MatchResult {
  const hs = anySide(state, homeId, idx);
  const as = anySide(state, awayId, idx);
  const players: Record<number, Player> = {};
  for (const p of [...hs.squad, ...as.squad]) players[p.id] = p;
  const home = hs.club;
  const away = as.club;
  const attendance = cupAttendance(state, rng, home, away, neutral);
  const r = simulateMatch(rng, players, hs, as, {
    fixtureId, groupId, week: state.week, attendance, neutral, homeExtra: home.isPlayer && !neutral ? pitchHomeBonus(state.stadium) : 0,
  });
  noteStints(state, [...hs.squad, ...as.squad]);
  applyMatchToPlayers(rng, r, players, hs.squad, as.squad);
  trackLoanMatch(state, r);
  played.add(homeId);
  played.add(awayId);
  const homeFans = home.fanbase;
  const awayFans = away.fanbase;
  if (state.clubs[homeId]) updateClubAfterMatch(state.clubs[homeId], r.homeGoals, r.awayGoals, awayFans);
  if (state.clubs[awayId]) updateClubAfterMatch(state.clubs[awayId], r.awayGoals, r.homeGoals, homeFans);
  const club = state.clubs[state.playerClubId];
  if (home.isPlayer || away.isPlayer) {
    for (const e of r.events) {
      const p = state.players[e.playerId];
      if (e.type !== 'injury' || !p || p.clubId !== club.id || p.loan) continue;
      const pitch = home.isPlayer && !neutral ? pitchInjuryFactor(state.stadium) : 1;
      p.injuryWeeks = Math.max(1, Math.round((p.injuryWeeks - 1) * physioFactor(state) * pitch)) + 1;
    }
  }
  if (home.isPlayer && !neutral) {
    // No season tickets in the cups: everyone pays at the gate.
    addMoney(club, 'Matchday tickets', Math.round(attendance * club.finances.ticketPrice * ticketMultiplier(state.stadium)));
    addMoney(club, 'Food and drink', Math.round(attendance * FINANCE.foodPerFan * foodPerFanMultiplier(state.stadium)));
  }
  if (away.isPlayer && gateShareTo === away.id && state.clubs[homeId]) {
    // The home tie was given up for the bigger ground: half the gate, paid in one go.
    const share = Math.round(attendance * aiCupGate(state, home, away).price * GATE_SHARE);
    addMoney(club, 'Cup gate share', share);
    addNews(state, 'Cup gate share paid', `${attendance.toLocaleString('en-GB')} fans at ${home.shortName}'s ground. Half the gate, ${formatMoney(state, share)}, goes to ${club.shortName}.`, 'good');
  }
  return r;
}

function reportCupMatch(state: GameState, r: MatchResult, label: string, neutral: boolean, tie?: CupTie): void {
  // Reuses the league match report, with the competition in front.
  reportPlayerMatch(state, r, label, neutral);
  if (tie && tie.winner !== undefined && (tie.legs.length > 1 || tie.pens)) {
    const note = tieNote(state, tie);
    if (note) addNews(state, note, `${label}.`, tie.winner === state.playerClubId ? 'good' : 'bad');
  }
}

export function tieLine(state: GameState, t: CupTie): string {
  const h = anyClub(state, t.home).shortName;
  const a = anyClub(state, t.away).shortName;
  const [hg, ag] = aggregate(t);
  return `${h} ${hg}-${ag} ${a}${t.pens ? `, ${anyClub(state, t.winner!).shortName} win ${t.pens} on penalties` : ''}.`;
}

// ---------- the Continental Champions Cup ----------

function strengthOf(state: GameState, id: number, idx: Map<number, Player[]>): number {
  const cc = state.continental;
  const squad = cc?.foreignClubs[id] ? foreignSquad(cc, id) : (idx.get(id) ?? []);
  const best = squad.map((p) => p.rating).sort((a, b) => b - a).slice(0, 11);
  return best.reduce((a, b) => a + b, 0) / Math.max(1, best.length);
}

/**
 * Set up the Continental Champions Cup from the top tier's final table. Called
 * at the end of the league season; its matchdays are played as the off-season
 * weeks pass (see offseason.ts).
 */
export interface ContinentalPlaces {
  /** Top-tier places that go straight into the group stage. */
  direct: number;
  /** Places after those that play the qualifying round. */
  qualifying: number;
}

/**
 * Every nation's Continental Champions Cup places. The base comes from
 * CUPS.continentalPlaces by nation rank. The qualifying round must fill exactly
 * the group places the direct entrants leave, so if the base gives too few
 * qualifiers, extra places go to nations in rank order (one each, round and
 * round); too many, and the lowest-ranked nations lose them first.
 */
export function continentalPlaces(): Record<NationId, ContinentalPlaces> {
  const byRank = [...NATION_IDS].sort((a, b) => NATIONS[a].rank - NATIONS[b].rank);
  const out = {} as Record<NationId, ContinentalPlaces>;
  for (const n of byRank) {
    const row = CUPS.continentalPlaces.find((r) => NATIONS[n].rank <= r.rank)!;
    out[n] = { direct: row.direct, qualifying: row.qualifying };
  }
  const direct = byRank.reduce((a, n) => a + out[n].direct, 0);
  const wanted = Math.max(0, 2 * (CUPS.continentalGroupClubs - direct));
  let qualifying = byRank.reduce((a, n) => a + out[n].qualifying, 0);
  for (let i = 0; qualifying < wanted; i++, qualifying++) out[byRank[i % byRank.length]].qualifying++;
  for (let i = byRank.length - 1; qualifying > wanted; i = (i - 1 + byRank.length) % byRank.length) {
    if (out[byRank[i]].qualifying > 0) {
      out[byRank[i]].qualifying--;
      qualifying--;
    }
  }
  return out;
}

/** Plain words for a nation's places, e.g. "1st and 2nd go straight into the groups, and 3rd plays the qualifying round". */
export function continentalPlacesText(nation: NationId): string {
  const p = continentalPlaces()[nation];
  const places = (from: number, count: number) => {
    const list = Array.from({ length: count }, (_, i) => ordinal(from + i));
    return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0];
  };
  const direct = `${places(1, p.direct)} ${p.direct > 1 ? 'go' : 'goes'} straight into the groups`;
  if (!p.qualifying) return direct;
  return `${direct}, and ${places(p.direct + 1, p.qualifying)} ${p.qualifying > 1 ? 'play' : 'plays'} the qualifying round`;
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

/** How the Continental Champions Cup works, for the cup screen. */
export function continentalHowItWorks(nation: NationId): string {
  const all = continentalPlaces();
  const direct = NATION_IDS.reduce((a, n) => a + all[n].direct, 0);
  const qualifying = NATION_IDS.reduce((a, n) => a + all[n].qualifying, 0);
  return (
    `${direct + qualifying} clubs from ${NATION_IDS.length} nations. The higher a nation's rank, the more places its top tier gets: ` +
    `${direct} clubs go straight into the groups and ${qualifying} play a two-legged qualifying round for the other ${qualifying / 2} places. ` +
    `In ${NATIONS[nation].name}, ${continentalPlacesText(nation)}. ` +
    `The top two of each group of four reach two-legged knockout rounds, and the final is one match at a neutral ground. ` +
    `It is played after the league season, with squads frozen until your run ends.`
  );
}

/**
 * Set up the Continental Champions Cup from the top tier's final table. Called
 * at the end of the league season; its matchdays are played as the off-season
 * weeks pass (see offseason.ts).
 */
export function startContinental(state: GameState, rng: Rng, table: TableRow[]): void {
  const cc: ContinentalCup = {
    name: CONTINENTAL_NAME,
    season: state.season,
    step: 0,
    groups: [],
    groupSteps: GROUP_STEPS,
    koSteps: KO_STEPS,
    knockout: [],
    foreignClubs: {},
    foreignManagers: {},
    foreignPlayers: {},
    nationOf: {},
    finish: {},
  };
  state.continental = cc;
  const places = continentalPlaces();
  const qualifiers: number[] = [];
  const enter = (id: number, nation: NationId, place: number) => {
    cc.nationOf[id] = nation;
    cc.finish[id] = place;
    if (place > places[nation].direct) qualifiers.push(id);
  };
  const mine = places[state.nation];
  table.slice(0, mine.direct + mine.qualifying).forEach((r, i) => enter(r.clubId, state.nation, i + 1));
  for (const nation of NATION_IDS) {
    if (nation === state.nation) continue;
    const p = places[nation];
    for (let place = 1; place <= p.direct + p.qualifying; place++) enter(createForeignClub(state, rng, cc, nation, place), nation, place);
  }

  // Qualifying round: the stronger half is seeded against the weaker half, never two clubs from one nation. The seeded club hosts the second leg.
  const idx = squadIndex(state);
  const byStrength = [...qualifiers].sort((a, b) => strengthOf(state, b, idx) - strengthOf(state, a, idx));
  const half = byStrength.length / 2;
  const pairs = pairUp(rng, byStrength.slice(0, half), byStrength.slice(half), (a, b) => cc.nationOf[a] !== cc.nationOf[b]);
  cc.knockout.push({
    name: KO_NAMES[0],
    weeks: KO_STEPS[0],
    ties: pairs.map(([s, u]) => ({ id: state.nextId++, home: u, away: s, legs: [], twoLegs: true })),
    byes: [],
  });

  const me = state.playerClubId;
  const club = state.clubs[me];
  if (cc.nationOf[me]) {
    const place = cc.finish[me];
    if (place <= mine.direct) {
      addNews(state, `Into the ${CONTINENTAL_NAME}!`, `Finishing ${ordinalWord(place)} puts ${club.name} straight into the group stage, which starts once the qualifying round is played.`, 'good');
    } else {
      addMoney(club, 'Prize money', CUPS.continental.qualifying);
      const t = playerTieIn(cc.knockout[0], me)!;
      const opp = anyClub(state, t.home === me ? t.away : t.home);
      addNews(
        state,
        `${CONTINENTAL_NAME} qualifying`,
        `Finishing ${ordinalWord(place)} earns a two-legged qualifying tie against ${opp.name} (${countryName(cc.nationOf[opp.id])}), worth ${formatMoney(state, CUPS.continental.qualifying)}. Win it to reach the group stage.`,
        'good',
      );
    }
  }
}

function ordinalWord(n: number): string {
  return ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][n - 1] ?? ordinal(n);
}

/** Pairs every club in a with one in b, keeping to the rule where the draw allows. */
function pairUp(rng: Rng, a: number[], b: number[], ok: (x: number, y: number) => boolean): [number, number][] {
  for (let attempt = 0; attempt < 300; attempt++) {
    const pool = rng.shuffle([...b]);
    const out: [number, number][] = [];
    let good = true;
    for (const x of rng.shuffle([...a])) {
      const i = pool.findIndex((y) => ok(x, y));
      if (i < 0) {
        good = false;
        break;
      }
      out.push([x, pool[i]]);
      pool.splice(i, 1);
    }
    if (good) return out;
  }
  const pool = rng.shuffle([...b]);
  return a.map((x, i) => [x, pool[i]]);
}

function createForeignClub(state: GameState, rng: Rng, cc: ContinentalCup, nation: NationId, place: number): number {
  const id = state.nextId++;
  // Look-alikes of the nation's real clubs, the higher places drawn from its biggest names.
  const takenNames = new Set(Object.values(cc.foreignClubs).map((c) => c.name));
  const window = realClubs(nation).slice(place - 1, place + 3).filter((c) => !takenNames.has(c.name));
  const look = window.length ? rng.pick(window) : null;
  let town: string;
  let name: string;
  if (look) {
    town = look.town;
    name = look.name;
  } else {
    const taken = new Set(Object.values(cc.foreignClubs).map((c) => c.town));
    town = townName(rng, nation);
    for (let i = 0; i < 20 && taken.has(town); i++) town = townName(rng, nation);
    name = clubName(rng, nation, town);
  }
  const quality = TIER_QUALITY[1] + NATIONS[nation].strength + ([4, 2, 0, -1, -2, -3][place - 1] ?? -4) + rng.normal() * 2;
  const managerId = state.nextId++;
  cc.foreignManagers[managerId] = createManager(rng, managerId, nation, quality + rng.normal() * 4, worldNames(state));
  let kit = look ? { ...look.kit } : null;
  if (!kit) {
    const primary = rng.pick(KIT_COLOURS);
    let secondary = rng.pick(KIT_COLOURS);
    while (secondary === primary) secondary = rng.pick(KIT_COLOURS);
    kit = { primary, secondary };
  }
  const fanbase = Math.round(rng.range(30_000, 80_000));
  cc.foreignClubs[id] = {
    id,
    name,
    shortName: look ? look.short : shortName(name, town),
    town,
    kit,
    awayKit: look ? { ...look.away } : undefined,
    badge: look ? structuredClone(look.badge) : { shape: rng.pick(BADGE_SHAPES), icon: rng.pick(BADGE_ICONS) },
    reputation: Math.round(Math.max(60, Math.min(98, 80 + (quality - TIER_QUALITY[1]) * 1.5))),
    fanbase,
    fanMood: 60,
    stadiumCapacity: Math.round((fanbase * rng.range(0.9, 1.3)) / 500) * 500,
    managerId,
    isPlayer: false,
    finances: emptyFinances(0, 50),
    sponsorStrength: 5,
    trainingGround: 8,
    academy: 7,
    history: [],
  };
  cc.nationOf[id] = nation;
  // A lean squad of 18 (one fewer centre-back, full-back, holding midfielder and striker), which keeps the save small.
  for (const p of createSquad(rng, () => state.nextId++, id, nation, quality, worldNames(state)).filter((_, i) => ![3, 7, 11, 21].includes(i))) {
    p.region = nation;
    cc.foreignPlayers[p.id] = p;
  }
  return id;
}

/** Drop the players and manager of a foreign club that is out; the club stays for the results. */
function releaseForeign(cc: ContinentalCup, id: number): void {
  const club = cc.foreignClubs[id];
  if (!club) return;
  for (const p of Object.values(cc.foreignPlayers)) if (p.clubId === id) delete cc.foreignPlayers[p.id];
  delete cc.foreignManagers[club.managerId];
}

/** Clubs whose squads still matter. */
function stillIn(cc: ContinentalCup): Set<number> {
  if (cc.step >= CONTINENTAL_STEPS) return new Set();
  const out = new Set<number>(Object.keys(cc.nationOf).map(Number));
  for (const r of cc.knockout) for (const t of r.ties) if (t.winner !== undefined) out.delete(t.winner === t.home ? t.away : t.home);
  if (cc.knockout.length > 1) for (const g of cc.groups) for (const row of computeTable(g).slice(2)) out.delete(row.clubId);
  return out;
}

/**
 * Between matchdays the foreign squads recover as in a normal week (the home
 * nation's players recover in the off-season weekly tick). When two matchdays
 * fall in one week, everyone only gets the few days in between.
 */
function restBetweenMatchdays(state: GameState, cc: ContinentalCup, idx: Map<number, Player[]>, sameWeek: boolean): void {
  for (const p of Object.values(cc.foreignPlayers)) {
    if (sameWeek) {
      p.fitness = Math.min(100, p.fitness + CUPS.midweekRecovery);
      continue;
    }
    p.fitness = Math.min(100, p.fitness + 40);
    if (p.injuryWeeks > 0) p.injuryWeeks--;
    p.morale += (62 - p.morale) * 0.3;
  }
  if (!sameWeek) return;
  for (const id of Object.keys(cc.nationOf).map(Number)) {
    if (!state.clubs[id]) continue;
    for (const p of idx.get(id) ?? []) p.fitness = Math.min(100, p.fitness + CUPS.midweekRecovery);
  }
}

/** Play one continental matchday. */
function playStep(state: GameState, rng: Rng, cc: ContinentalCup): CupWeek {
  const idx = squadIndex(state);
  if (cc.step > 0) restBetweenMatchdays(state, cc, idx, continentalStepWeek(cc.step - 1) === continentalStepWeek(cc.step));
  const step = cc.step;
  const results: MatchResult[] = [];
  let playerMatch: MatchResult | null = null;
  const played = new Set<number>();
  const me = state.playerClubId;
  for (const g of cc.groups) {
    for (const f of g.fixtures) {
      if (f.played || f.week !== step) continue;
      const r = playMatch(state, rng, idx, f.home, f.away, f.id, 'CC-group', false, played);
      f.played = true;
      f.homeGoals = r.homeGoals;
      f.awayGoals = r.awayGoals;
      results.push(r);
      if (r.home === me || r.away === me) {
        playerMatch = r;
        const us = r.home === me ? r.homeGoals : r.awayGoals;
        const them = r.home === me ? r.awayGoals : r.homeGoals;
        reportCupMatch(state, r, `${cc.name} ${g.name}`, false);
        if (us >= them) addMoney(state.clubs[me], 'Prize money', us > them ? CUPS.continental.groupWin : CUPS.continental.groupDraw);
      }
    }
  }
  const round = cc.knockout[cc.knockout.length - 1];
  if (round) {
    const res = playRound(state, rng, idx, round, cc.name, 'CC', step, played);
    results.push(...res.results);
    if (res.playerMatch) playerMatch = res.playerMatch;
    if (res.finished && res.results.length) afterContinentalRound(state, rng, cc);
  }
  if (step === GROUP_STEPS[GROUP_STEPS.length - 1]) drawLast16(state, rng, cc);
  cc.step++;
  const keep = stillIn(cc);
  for (const id of Object.keys(cc.foreignClubs).map(Number)) if (!keep.has(id)) releaseForeign(cc, id);
  return { playerMatch, results: shortList(state, results, playerMatch) };
}

/** Plays matchdays up to and including the given one. */
export function playContinentalUpTo(state: GameState, rng: Rng, step: number): CupWeek {
  const out: CupWeek = { playerMatch: null, results: [] };
  const cc = state.continental;
  if (!cc || cc.season !== state.season) return out;
  while (cc.step < CONTINENTAL_STEPS && cc.step <= step) {
    const res = playStep(state, rng, cc);
    if (res.playerMatch) out.playerMatch = res.playerMatch;
    out.results.push(...res.results);
  }
  return out;
}

/** Plays every matchday that falls in the given off-season week (and any earlier one still unplayed). */
export function playContinentalWeek(state: GameState, rng: Rng, week: number): CupWeek {
  let last = -1;
  for (let s = 0; s < CONTINENTAL_STEPS; s++) if (continentalStepWeek(s) <= week) last = s;
  return playContinentalUpTo(state, rng, last);
}

/** Continue after the season: play the player's continental match this week (the off-season week moves on once there is none left). */
export function playContinentalStep(state: GameState): WeekReport {
  return playOffseasonMatch(state);
}

/** Finish any continental matches still to play, without the player's input. */
export function finishContinental(state: GameState, rng: Rng): void {
  const cc = state.continental;
  while (cc && cc.step < CONTINENTAL_STEPS) playStep(state, rng, cc);
}

function afterQualifying(state: GameState, rng: Rng, cc: ContinentalCup): void {
  const qualified = new Set(cc.knockout[0].ties.flatMap((t) => [t.home, t.away]));
  const direct = Object.keys(cc.finish).map(Number).filter((id) => !qualified.has(id));
  const through = cc.knockout[0].ties.map((t) => t.winner!);
  const me = state.playerClubId;
  const mine = playerTieIn(cc.knockout[0], me);
  if (mine && mine.winner !== me) addNews(state, `Out of the ${cc.name}`, `${state.clubs[me].shortName} fall in the qualifying round.`, 'bad');

  // Four pots by strength; one club from each pot per group, never two from one nation.
  const idx = squadIndex(state);
  const all = [...direct, ...through].sort((a, b) => strengthOf(state, b, idx) - strengthOf(state, a, idx));
  const groups = drawGroups(rng, all, (id) => cc.nationOf[id]);
  cc.groups = groups.map((ids, i) => ({
    id: `CC-${GROUP_LETTERS[i]}`,
    name: `Group ${GROUP_LETTERS[i]}`,
    tier: 0,
    clubIds: ids,
    fixtures: groupFixtures(state, rng, ids, GROUP_STEPS),
  }));
  const g = cc.groups.find((x) => x.clubIds.includes(me));
  if (g) {
    const club = state.clubs[me];
    addMoney(club, 'Prize money', CUPS.continental.entry);
    const rivals = g.clubIds.filter((id) => id !== me).map((id) => `${anyClub(state, id).name} (${countryName(cc.nationOf[id])})`);
    addNews(state, `${cc.name} group stage`, `${club.name} are in ${g.name} with ${rivals.join(', ')}. Reaching the groups earns ${formatMoney(state, CUPS.continental.entry)}.`, 'good');
  }
}

function drawGroups(rng: Rng, seeded: number[], nation: (id: number) => string): number[][] {
  const groupCount = seeded.length / 4;
  for (let attempt = 0; attempt < 300; attempt++) {
    const groups: number[][] = Array.from({ length: groupCount }, () => []);
    let ok = true;
    for (let pot = 0; pot < 4 && ok; pot++) {
      const clubs = rng.shuffle(seeded.slice(pot * groupCount, (pot + 1) * groupCount));
      for (const id of clubs) {
        const open = groups.filter((g) => g.length === pot && !g.some((x) => nation(x) === nation(id)));
        if (!open.length) {
          ok = false;
          break;
        }
        rng.pick(open).push(id);
      }
    }
    if (ok) return groups;
  }
  // Fallback: plain pots without the nation rule.
  const groups: number[][] = Array.from({ length: groupCount }, () => []);
  for (let pot = 0; pot < 4; pot++) rng.shuffle(seeded.slice(pot * groupCount, (pot + 1) * groupCount)).forEach((id, i) => groups[i].push(id));
  return groups;
}

/** Double round robin for a group of four over six matchdays. */
function groupFixtures(state: GameState, rng: Rng, ids: number[], steps: number[]): Fixture[] {
  const [a, b, c, d] = rng.shuffle([...ids]);
  const rounds: [number, number][][] = [
    [[a, b], [c, d]],
    [[d, a], [b, c]],
    [[a, c], [d, b]],
  ];
  const all = [...rounds, ...rounds.map((r) => r.map(([h, aw]) => [aw, h] as [number, number]))];
  return all.flatMap((pairs, md) => pairs.map(([home, away]) => ({ id: state.nextId++, week: steps[md], home, away, played: false })));
}

function drawLast16(state: GameState, rng: Rng, cc: ContinentalCup): void {
  const tables = cc.groups.map((g) => computeTable(g));
  const winners = tables.map((t) => t[0].clubId);
  const runners = tables.map((t) => t[1].clubId);
  const group = (id: number) => cc.groups.findIndex((g) => g.clubIds.includes(id));
  // Winners meet a runner-up from another group and another nation where possible, and host the second leg.
  let pairs = pairUp(rng, winners, runners, (w, r) => group(w) !== group(r) && cc.nationOf[w] !== cc.nationOf[r]);
  if (pairs.some(([w, r]) => group(w) === group(r))) pairs = pairUp(rng, winners, runners, (w, r) => group(w) !== group(r));
  cc.knockout.push({
    name: KO_NAMES[1],
    weeks: KO_STEPS[1],
    ties: pairs.map(([w, r]) => ({ id: state.nextId++, home: r, away: w, legs: [], twoLegs: true })),
    byes: [],
  });
  const me = state.playerClubId;
  const gi = cc.groups.findIndex((g) => g.clubIds.includes(me));
  if (gi < 0) return;
  const club = state.clubs[me];
  const pos = tables[gi].findIndex((r) => r.clubId === me) + 1;
  if (pos <= 2) {
    addMoney(club, 'Prize money', CUPS.continental.reach[0]);
    const t = playerTieIn(cc.knockout[1], me)!;
    const opp = anyClub(state, t.home === me ? t.away : t.home);
    addNews(state, `Into the ${cc.name} last 16!`, `${pos === 1 ? 'Group winners' : 'Through in second place'}, worth ${formatMoney(state, CUPS.continental.reach[0])}. Next: ${opp.name} (${countryName(cc.nationOf[opp.id])}) over two legs.`, 'good');
  } else {
    addNews(state, `Out of the ${cc.name}`, `${club.shortName} finish ${pos === 3 ? 'third' : 'fourth'} in ${cc.groups[gi].name}.`, 'bad');
  }
}

function afterContinentalRound(state: GameState, rng: Rng, cc: ContinentalCup): void {
  const index = cc.knockout.length - 1;
  if (index === 0) {
    afterQualifying(state, rng, cc);
    return;
  }
  const round = cc.knockout[index];
  const me = state.playerClubId;
  const club = state.clubs[me];
  const mine = playerTieIn(round, me);
  const winners = round.ties.map((t) => t.winner!);
  if (mine?.winner === me && index < KO_NAMES.length - 1) {
    const prize = CUPS.continental.reach[index];
    addMoney(club, 'Prize money', prize);
    club.fanMood = Math.min(100, club.fanMood + 5);
    addNews(state, `${club.shortName} reach the ${cc.name} ${KO_NAMES[index + 1].toLowerCase()}`, `Worth ${formatMoney(state, prize)} in prize money.`, 'good');
  }
  if (winners.length === 1) {
    cc.winner = winners[0];
    if (cc.winner === me) winContinental(state, cc);
    else addNews(state, `${anyClub(state, cc.winner).name} win the ${cc.name}`, `The ${countryName(cc.nationOf[cc.winner])} club are champions of the continent. ${tieLine(state, round.ties[0])}`, 'neutral');
    return;
  }
  const pool = rng.shuffle([...winners]);
  const next = index + 1;
  const final = next === KO_NAMES.length - 1;
  const ties: CupTie[] = [];
  for (let i = 0; i + 1 < pool.length; i += 2) ties.push({ id: state.nextId++, home: pool[i], away: pool[i + 1], legs: [], twoLegs: !final, neutral: final || undefined });
  cc.knockout.push({ name: KO_NAMES[next], weeks: KO_STEPS[next], ties, byes: [] });
  const t = playerTieIn(cc.knockout[next], me);
  if (t) {
    const opp = anyClub(state, t.home === me ? t.away : t.home);
    addNews(state, `${cc.name} draw`, `${KO_NAMES[next]}: ${opp.name} (${countryName(cc.nationOf[opp.id])})${final ? ' in the final, at a neutral ground' : `, first leg ${t.home === me ? 'at home' : 'away'}`}.`, 'neutral');
  }
}

function winContinental(state: GameState, cc: ContinentalCup): void {
  const club = state.clubs[state.playerClubId];
  addMoney(club, 'Prize money', CUPS.continental.champion);
  state.trophies.push(`${cc.name} winners, ${seasonLabel(cc.season)}`);
  club.fanMood = 100;
  club.fanbase = Math.round(club.fanbase * 1.15);
  club.reputation = Math.min(100, club.reputation + 8);
  state.boardTrust = 100;
  const seasons = cc.season - state.startSeason + 1;
  if (!state.victory) state.victory = { season: cc.season, seasons, seen: false };
  addNews(state, `${club.name} are champions of the continent!`, `${state.chairmanName}'s club win the ${cc.name}, ${seasons} season${seasons === 1 ? '' : 's'} after starting out. Winner's bonus: ${formatMoney(state, CUPS.continental.champion)}.`, 'good');
}

/** Lines for the season-end screen. */
export function cupSeasonNotes(state: GameState): string[] {
  const out: string[] = [];
  const me = state.playerClubId;
  const cup = state.cup;
  if (cup) {
    const lostFinal = exitRound(cup.rounds, me)?.round.name === 'Final';
    const winner = cup.winner !== undefined && cup.winner !== me && !lostFinal ? ` Won by ${anyClub(state, cup.winner).name}.` : '';
    out.push(`${cup.name}: ${cupStatus(state, 'cup')}${winner}`);
  }
  const cc = state.continental;
  if (cc && cc.season === state.season) {
    if (cc.nationOf[me]) out.push(`${cc.name}: ${cupStatus(state, 'continental')}`);
    const lostFinal = exitRound(cc.knockout, me)?.round.name === 'Final';
    if (cc.winner !== undefined && cc.winner !== me && !lostFinal) out.push(`${anyClub(state, cc.winner).name} (${countryName(cc.nationOf[cc.winner])}) won the ${cc.name}.`);
  }
  return out;
}

/** Close the victory screen; the career carries on. */
export function closeVictory(state: GameState): void {
  if (state.victory) state.victory.seen = true;
}

/** The first cups ran the continental cup during the season; a save caught with one of those drops it. */
export function migrateCups(state: GameState): void {
  const cc = state.continental as ContinentalCup | null | undefined;
  if (cc && cc.step === undefined) state.continental = null;
}
