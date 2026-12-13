import { CUPS, FINANCE, TIER_QUALITY } from './config';
import { addMoney, defaultTicketPrice, expectedAttendance, formatMoney } from './finance';
import { computeTable, PRESEASON_WEEKS } from './league';
import { applyMatchToPlayers, prepareSide, simulateMatch, type Side } from './match';
import { leagueWeeks, NATIONS, NATION_IDS } from './nations';
import { clubName, shortName, townName } from './names';
import { createSquad } from './players';
import type { Rng } from './rng';
import { physioFactor } from './staff';
import { demandMultiplier, foodPerFanMultiplier, pitchHomeBonus, pitchInjuryFactor, ticketMultiplier } from './stadium';
import { trackLoanMatch } from './loanOut';
import type {
  Club, ContinentalCup, Cup, CupRound, CupTie, Fixture, GameState, MatchResult, NationId, Player, TableRow,
} from './types';
import { BADGE_ICONS, BADGE_SHAPES, createManager, emptyFinances, KIT_COLOURS } from './worldgen';
import { addNews, reportPlayerMatch, sideFor, updateClubAfterMatch } from './engine';

// The domestic cup (every club in the nation's five tiers, one-off knockout
// ties) and the Continental Champions Cup (the top clubs of the top tier plus
// clubs from the other seven nations: groups of four, two-legged knockout
// rounds and a one-off final). Cup ties are played midweek, before the
// weekend's league matches. Winning the Continental Champions Cup wins the game.

export const CONTINENTAL_NAME = 'Continental Champions Cup';
const GROUP_LETTERS = 'ABCDEFGH';
const KO_NAMES = ['Last 16', 'Quarter-finals', 'Semi-finals', 'Final'];
const ORDINAL_ROUNDS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];

/** Where the continental rounds fall, as shares of the league season. */
const GROUP_AT = [0.1, 0.16, 0.22, 0.28, 0.34, 0.4];
const KO_AT = [[0.52, 0.56], [0.64, 0.68], [0.78, 0.82], [0.97]];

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

/** Weeks at the given shares of [from, to], kept in order and off weeks already taken. */
function spread(from: number, to: number, shares: number[], taken: Set<number>): number[] {
  const out: number[] = [];
  let prev = from - 1;
  for (const s of shares) {
    let w = Math.max(prev + 1, Math.round(from + s * (to - from)));
    while (taken.has(w) && w < to) w++;
    w = Math.min(w, to);
    taken.add(w);
    out.push(w);
    prev = w;
  }
  return out;
}

function domesticRoundCount(entrants: number): { rounds: number; full: number } {
  let full = 1;
  while (full * 2 <= entrants) full *= 2;
  return { rounds: Math.log2(full) + (entrants > full ? 1 : 0), full };
}

function domesticRoundNames(count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const left = count - i;
    if (left === 1) return 'Final';
    if (left === 2) return 'Semi-finals';
    if (left === 3) return 'Quarter-finals';
    return `${ORDINAL_ROUNDS[i] ?? `Round ${i + 1}`} round`;
  });
}

// ---------- setting up a season's cups ----------

/**
 * Draw this season's cups. fromWeek is the first week a round may be played;
 * saves from before cups existed start them part-way through a season, when
 * enough weeks are left.
 */
export function setupCups(state: GameState, rng: Rng, fromWeek = PRESEASON_WEEKS): void {
  const to = lastLeagueWeek(state);
  const entrants = state.groups
    .flatMap((g) => g.clubIds.map((id) => ({ id, tier: g.tier, rep: state.clubs[id].reputation })))
    .sort((a, b) => a.tier - b.tier || b.rep - a.rep || a.id - b.id)
    .map((x) => x.id);
  const { rounds } = domesticRoundCount(entrants.length);
  const weeksLeft = to - fromWeek + 1;
  const taken = new Set<number>();
  state.continental = null;
  state.cup = null;
  if (weeksLeft >= GROUP_AT.length + 7 + rounds + 2) {
    const groupWeeks = spread(fromWeek, to, GROUP_AT, taken);
    const koSchedule = KO_AT.map((legs) => spread(fromWeek, to, legs, taken));
    state.continental = createContinental(state, rng, groupWeeks, koSchedule);
  }
  if (weeksLeft >= rounds + 1) {
    const shares = Array.from({ length: rounds }, (_, i) => 0.05 + (0.88 * i) / Math.max(1, rounds - 1));
    // Weeks already used by the continental cup are skipped, so a club never plays two cup ties in one week.
    const weeks = spread(fromWeek, to, shares, taken);
    state.cup = createDomestic(state, rng, entrants, weeks.map((w) => [w]));
  }
}

function createDomestic(state: GameState, rng: Rng, entrants: number[], schedule: number[][]): Cup {
  const { full } = domesticRoundCount(entrants.length);
  const cup: Cup = {
    name: NATIONS[state.nation].cupName,
    season: state.season,
    schedule,
    roundNames: domesticRoundNames(schedule.length),
    rounds: [],
    entrants,
  };
  // The best-ranked clubs skip the first round when the numbers are not a power of two.
  const byes = entrants.length > full ? entrants.slice(0, 2 * full - entrants.length) : [];
  drawDomesticRound(state, rng, cup, entrants.filter((id) => !byes.includes(id)), byes);
  const pr = playerTieIn(cup.rounds[0], state.playerClubId);
  if (pr) {
    const opp = anyClub(state, pr.home === state.playerClubId ? pr.away : pr.home);
    addNews(state, `${cup.name} draw`, `${cup.roundNames[0]}: ${pr.home === state.playerClubId ? `at home to ${opp.name}` : `away at ${opp.name}`} in week ${cup.rounds[0].weeks[0] + 1}.`, 'neutral');
  } else if (byes.includes(state.playerClubId)) {
    addNews(state, `${cup.name} draw`, `As one of the top-ranked clubs, you go straight into the ${cup.roundNames[1]}.`, 'neutral');
  }
  return cup;
}

/** One-off ties; the club from the lower tier plays at home. The final is at a neutral ground. */
function drawDomesticRound(state: GameState, rng: Rng, cup: Cup, playing: number[], byes: number[]): void {
  const index = cup.rounds.length;
  const final = index === cup.roundNames.length - 1;
  const pool = rng.shuffle([...playing]);
  const ties: CupTie[] = [];
  for (let i = 0; i + 1 < pool.length; i += 2) {
    let home = pool[i];
    let away = pool[i + 1];
    if (!final && tierOf(state, away) > tierOf(state, home)) [home, away] = [away, home];
    ties.push({ id: state.nextId++, home, away, legs: [], twoLegs: false, neutral: final || undefined });
  }
  cup.rounds.push({ name: cup.roundNames[index], weeks: cup.schedule[index], ties, byes });
}

function strengthOf(state: GameState, id: number, idx: Map<number, Player[]>): number {
  const cc = state.continental;
  const squad = cc?.foreignClubs[id] ? foreignSquad(cc, id) : (idx.get(id) ?? []);
  const best = squad.map((p) => p.rating).sort((a, b) => b - a).slice(0, 11);
  return best.reduce((a, b) => a + b, 0) / Math.max(1, best.length);
}

/** Top-tier clubs that qualify: last season's top finishers, or the biggest names in a brand-new world. */
export function continentalQualifiers(state: GameState): number[] {
  const top = state.groups.find((g) => g.tier === 1)!;
  const placed = top.clubIds
    .map((id) => ({ id, h: state.clubs[id].history.at(-1) }))
    .filter((x) => x.h && x.h.season === state.season - 1 && x.h.tier === 1)
    .sort((a, b) => a.h!.position - b.h!.position)
    .map((x) => x.id);
  const byRep = [...top.clubIds].sort((a, b) => state.clubs[b].reputation - state.clubs[a].reputation);
  const out = placed.slice(0, CUPS.continentalPlaces);
  for (const id of byRep) if (out.length < CUPS.continentalPlaces && !out.includes(id)) out.push(id);
  return out;
}

function createContinental(state: GameState, rng: Rng, groupWeeks: number[], koSchedule: number[][]): ContinentalCup {
  const cc: ContinentalCup = {
    name: CONTINENTAL_NAME,
    season: state.season,
    groups: [],
    groupWeeks,
    koSchedule,
    knockout: [],
    foreignClubs: {},
    foreignManagers: {},
    foreignPlayers: {},
    nationOf: {},
  };
  const home = continentalQualifiers(state);
  for (const id of home) cc.nationOf[id] = state.nation;
  for (const nation of NATION_IDS) {
    if (nation === state.nation) continue;
    for (let rank = 0; rank < CUPS.continentalPlaces; rank++) createForeignClub(state, rng, cc, nation, rank);
  }
  state.continental = cc;

  // Four pots by strength; one club from each pot per group, never two from one nation.
  const idx = new Map<number, Player[]>();
  for (const id of home) idx.set(id, Object.values(state.players).filter((p) => p.clubId === id && !p.academy && !p.loan));
  const all = Object.keys(cc.nationOf).map(Number).sort((a, b) => strengthOf(state, b, idx) - strengthOf(state, a, idx));
  const groups: number[][] = drawGroups(rng, all, (id) => cc.nationOf[id]);
  cc.groups = groups.map((ids, i) => ({
    id: `CC-${GROUP_LETTERS[i]}`,
    name: `Group ${GROUP_LETTERS[i]}`,
    tier: 0,
    clubIds: ids,
    fixtures: groupFixtures(state, rng, ids, groupWeeks),
  }));

  if (home.includes(state.playerClubId)) {
    const club = state.clubs[state.playerClubId];
    addMoney(club, 'Prize money', CUPS.continental.entry);
    const g = cc.groups.find((x) => x.clubIds.includes(club.id))!;
    const rivals = g.clubIds.filter((id) => id !== club.id).map((id) => `${anyClub(state, id).name} (${countryName(cc.nationOf[id])})`);
    addNews(state, `Into the ${CONTINENTAL_NAME}!`, `${club.name} are in ${g.name} with ${rivals.join(', ')}. Taking part earns ${formatMoney(state, CUPS.continental.entry)}.`, 'good');
  }
  return cc;
}

function drawGroups(rng: Rng, seeded: number[], nation: (id: number) => string): number[][] {
  const groupCount = seeded.length / 4;
  for (let attempt = 0; attempt < 200; attempt++) {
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
function groupFixtures(state: GameState, rng: Rng, ids: number[], weeks: number[]): Fixture[] {
  const [a, b, c, d] = rng.shuffle([...ids]);
  const rounds: [number, number][][] = [
    [[a, b], [c, d]],
    [[d, a], [b, c]],
    [[a, c], [d, b]],
  ];
  const all = [...rounds, ...rounds.map((r) => r.map(([h, aw]) => [aw, h] as [number, number]))];
  return all.flatMap((pairs, md) => pairs.map(([home, away]) => ({ id: state.nextId++, week: weeks[md], home, away, played: false })));
}

const COUNTRY: Record<string, string> = Object.fromEntries(NATION_IDS.map((n) => [n, NATIONS[n].name]));
export function countryName(code: string): string {
  return COUNTRY[code] ?? code;
}

function createForeignClub(state: GameState, rng: Rng, cc: ContinentalCup, nation: NationId, rank: number): number {
  const id = state.nextId++;
  const taken = new Set(Object.values(cc.foreignClubs).map((c) => c.town));
  let town = townName(rng, nation);
  for (let i = 0; i < 20 && taken.has(town); i++) town = townName(rng, nation);
  const name = clubName(rng, nation, town);
  const quality = TIER_QUALITY[1] + NATIONS[nation].strength + [4, 2, 0, -2][rank] + rng.normal() * 2;
  const managerId = state.nextId++;
  cc.foreignManagers[managerId] = createManager(rng, managerId, nation, quality + rng.normal() * 4);
  const primary = rng.pick(KIT_COLOURS);
  let secondary = rng.pick(KIT_COLOURS);
  while (secondary === primary) secondary = rng.pick(KIT_COLOURS);
  const fanbase = Math.round(rng.range(35_000, 80_000));
  cc.foreignClubs[id] = {
    id,
    name,
    shortName: shortName(name, town),
    town,
    kit: { primary, secondary },
    badge: { shape: rng.pick(BADGE_SHAPES), icon: rng.pick(BADGE_ICONS) },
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
  for (const p of createSquad(rng, () => state.nextId++, id, nation, quality)) {
    p.region = nation;
    cc.foreignPlayers[p.id] = p;
  }
  return id;
}

// ---------- the player's cup matches ----------

export interface CupMatch {
  competition: 'cup' | 'continental';
  /** e.g. "Association Challenge Cup, Third round" */
  label: string;
  /** Short name for lists: "Cup" or "CCC". */
  short: string;
  round: string;
  week: number;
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

/** Every cup match of a club this season that has been drawn so far, in week order. */
export function cupMatchesFor(state: GameState, clubId = state.playerClubId): CupMatch[] {
  const out: CupMatch[] = [];
  const cup = state.cup;
  if (cup) {
    for (const r of cup.rounds) {
      const t = playerTieIn(r, clubId);
      if (t) out.push(...tieMatches(state, t, r, 'cup', cup.name, 'Cup'));
    }
  }
  const cc = state.continental;
  if (cc) {
    const g = cc.groups.find((x) => x.clubIds.includes(clubId));
    if (g) {
      g.fixtures.forEach((f) => {
        if (f.home !== clubId && f.away !== clubId) return;
        const md = cc.groupWeeks.indexOf(f.week) + 1;
        out.push({
          competition: 'continental', label: `${cc.name}, ${g.name}`, short: 'CCC', round: `${g.name}, matchday ${md}`,
          week: f.week, home: f.home, away: f.away, neutral: false, played: f.played, homeGoals: f.homeGoals, awayGoals: f.awayGoals,
        });
      });
    }
    for (const r of cc.knockout) {
      const t = playerTieIn(r, clubId);
      if (t) out.push(...tieMatches(state, t, r, 'continental', cc.name, 'CCC'));
    }
  }
  return out.sort((a, b) => a.week - b.week);
}

function tieMatches(state: GameState, t: CupTie, r: CupRound, competition: CupMatch['competition'], name: string, short: string): CupMatch[] {
  return r.weeks.map((week, leg) => {
    const played = t.legs.length > leg;
    const [h, a] = leg === 0 ? [t.home, t.away] : [t.away, t.home];
    const goals = played ? (leg === 0 ? t.legs[0] : [t.legs[1][1], t.legs[1][0]]) : undefined;
    const round = t.twoLegs ? `${r.name}, ${leg === 0 ? 'first' : 'second'} leg` : r.name;
    let note: string | undefined;
    if (played && leg === t.legs.length - 1 && t.winner !== undefined) note = tieNote(state, t);
    return {
      competition, label: `${name}, ${round}`, short, round, week, home: h, away: a, neutral: !!t.neutral, played,
      homeGoals: goals?.[0], awayGoals: goals?.[1], note,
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

/** The player's cup match this week that has not been played yet. */
export function cupMatchThisWeek(state: GameState): CupMatch | undefined {
  if (state.phase !== 'season') return undefined;
  return cupMatchesFor(state).find((m) => m.week === state.week && !m.played);
}

export function nextCupMatch(state: GameState): CupMatch | undefined {
  if (state.phase !== 'season') return undefined;
  return cupMatchesFor(state).find((m) => !m.played && m.week >= state.week);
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
    const last = cup.rounds[cup.rounds.length - 1];
    if (!cup.entrants.includes(id)) return 'Not taking part.';
    if (last.byes.includes(id)) return `Straight into the ${cup.roundNames[cup.rounds.length]}.`;
    const t = playerTieIn(last, id);
    if (t && t.winner === undefined) return `Still in: ${last.name}, week ${last.weeks[t.legs.length] + 1}.`;
    return `Into the ${cup.roundNames[cup.rounds.length] ?? 'next round'}.`;
  }
  const cc = state.continental;
  if (!cc) return 'Not running this season.';
  if (!cc.nationOf[id]) return `Not qualified. Finish in the top ${CUPS.continentalPlaces} of the top tier to get in.`;
  if (cc.winner === id) return 'Champions of the continent!';
  const out = exitRound(cc.knockout, id);
  if (out) return exitText(state, out);
  const g = cc.groups.find((x) => x.clubIds.includes(id))!;
  const groupDone = g.fixtures.every((f) => f.played);
  if (groupDone && !cc.knockout.some((r) => playerTieIn(r, id))) {
    const pos = computeTable(g).findIndex((r) => r.clubId === id) + 1;
    return pos > 2 ? `Out: finished ${pos === 3 ? 'third' : 'fourth'} in ${g.name}.` : `Through from ${g.name}.`;
  }
  const last = cc.knockout[cc.knockout.length - 1];
  if (last && playerTieIn(last, id)) return `Still in: ${last.name}.`;
  const pos = computeTable(g).findIndex((r) => r.clubId === id) + 1;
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

// ---------- playing the ties ----------

export interface CupWeek {
  playerMatch: MatchResult | null;
  /** Results from the competition the player's club played in, or the domestic cup otherwise. */
  results: MatchResult[];
}

/**
 * Plays every cup match due this week. Safe to call more than once a week:
 * matches already played are skipped.
 */
export function playCupTies(state: GameState, rng: Rng, idx: Map<number, Player[]>): CupWeek {
  const week: CupWeek = { playerMatch: null, results: [] };
  const domestic: MatchResult[] = [];
  const continental: MatchResult[] = [];
  const played = new Set<number>();
  const cc = state.continental;
  if (cc) {
    let any = false;
    for (const g of cc.groups) {
      for (const f of g.fixtures) {
        if (f.played || f.week !== state.week) continue;
        if (!any) refreshForeign(cc);
        any = true;
        const r = playMatch(state, rng, idx, f.home, f.away, f.id, 'CC-group', false, played);
        f.played = true;
        f.homeGoals = r.homeGoals;
        f.awayGoals = r.awayGoals;
        continental.push(r);
        if (r.home === state.playerClubId || r.away === state.playerClubId) {
          week.playerMatch = r;
          const us = r.home === state.playerClubId ? r.homeGoals : r.awayGoals;
          const them = r.home === state.playerClubId ? r.awayGoals : r.homeGoals;
          reportCupMatch(state, r, `${cc.name}`, false);
          if (us >= them) addMoney(state.clubs[state.playerClubId], 'Prize money', us > them ? CUPS.continental.groupWin : CUPS.continental.groupDraw);
        }
      }
    }
    if (any && cc.groups.every((g) => g.fixtures.every((f) => f.played)) && cc.knockout.length === 0) drawLast16(state, rng, cc);
    const round = cc.knockout[cc.knockout.length - 1];
    if (round) {
      const res = playRound(state, rng, idx, round, cc.name, 'CC', played);
      continental.push(...res.results);
      if (res.playerMatch) week.playerMatch = res.playerMatch;
      if (res.finished) afterContinentalRound(state, rng, cc);
    }
  }
  const cup = state.cup;
  if (cup && cup.winner === undefined) {
    const round = cup.rounds[cup.rounds.length - 1];
    const res = playRound(state, rng, idx, round, cup.name, 'DC', played);
    domestic.push(...res.results);
    if (res.playerMatch) week.playerMatch = res.playerMatch;
    if (res.finished) afterDomesticRound(state, rng, cup);
  }
  // A few days between the midweek tie and the weekend.
  for (const id of played) for (const p of idx.get(id) ?? []) p.fitness = Math.min(100, p.fitness + CUPS.midweekRecovery);

  const mineContinental = week.playerMatch && continental.includes(week.playerMatch);
  const list = mineContinental || (!week.playerMatch && !domestic.length) ? continental : domestic;
  week.results = shortList(state, list, week.playerMatch);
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

/** Foreign clubs only play continental matches; they come to each one rested. */
function refreshForeign(cc: ContinentalCup): void {
  for (const p of Object.values(cc.foreignPlayers)) {
    p.fitness = Math.min(100, p.fitness + 40);
    p.injuryWeeks = Math.max(0, p.injuryWeeks - 2);
    p.morale += (62 - p.morale) * 0.3;
  }
}

function playRound(
  state: GameState, rng: Rng, idx: Map<number, Player[]>, round: CupRound, name: string, tag: string, played: Set<number>,
): { results: MatchResult[]; playerMatch: MatchResult | null; finished: boolean } {
  const results: MatchResult[] = [];
  let playerMatch: MatchResult | null = null;
  const leg = round.weeks.indexOf(state.week);
  if (leg < 0) return { results, playerMatch, finished: false };
  if (tag === 'CC' && state.continental) refreshForeign(state.continental);
  for (const t of round.ties) {
    if (t.legs.length !== leg) continue;
    const [h, a] = leg === 0 ? [t.home, t.away] : [t.away, t.home];
    const final = round.name === 'Final';
    const r = playMatch(state, rng, idx, h, a, t.id * 10 + leg, final ? `${tag}-final` : tag, !!t.neutral, played);
    t.legs.push(leg === 0 ? [r.homeGoals, r.awayGoals] : [r.awayGoals, r.homeGoals]);
    if (t.legs.length === round.weeks.length) decideTie(rng, t);
    results.push(r);
    const mine = r.home === state.playerClubId || r.away === state.playerClubId;
    if (mine) {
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
  played: Set<number>,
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
  applyMatchToPlayers(rng, r, players, hs.squad, as.squad);
  trackLoanMatch(state, r);
  played.add(homeId);
  played.add(awayId);
  if (state.clubs[homeId]) updateClubAfterMatch(state.clubs[homeId], r.homeGoals, r.awayGoals);
  if (state.clubs[awayId]) updateClubAfterMatch(state.clubs[awayId], r.awayGoals, r.homeGoals);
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
  return r;
}

function reportCupMatch(state: GameState, r: MatchResult, label: string, neutral: boolean, tie?: CupTie): void {
  // Reuses the league match report, with the competition in front.
  reportPlayerMatch(state, r, label, neutral);
  if (tie && tie.winner !== undefined && tie.legs.length > 1) {
    const note = tieNote(state, tie);
    if (note) addNews(state, note, `${label}.`, tie.winner === state.playerClubId ? 'good' : 'bad');
  } else if (tie?.pens) {
    addNews(state, tieNote(state, tie)!, `${label}.`, tie.winner === state.playerClubId ? 'good' : 'bad');
  }
}


// ---------- after a round ----------

function afterDomesticRound(state: GameState, rng: Rng, cup: Cup): void {
  const index = cup.rounds.length - 1;
  const round = cup.rounds[index];
  const roundsAfter = cup.roundNames.length - 1 - index;
  const me = state.playerClubId;
  const club = state.clubs[me];
  const mine = playerTieIn(round, me);
  if (mine?.winner === me) {
    const prize = Math.round((CUPS.domesticWinPrize[roundsAfter] ?? CUPS.domesticWinPrize[CUPS.domesticWinPrize.length - 1]) * NATIONS[state.nation].money);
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
  if (winners.length === 1) {
    cup.winner = winners[0];
    if (winners[0] !== me) addNews(state, `${anyClub(state, winners[0]).name} win the ${cup.name}`, `${round.ties[0] ? tieLine(state, round.ties[0]) : ''}`, 'neutral');
    return;
  }
  drawDomesticRound(state, rng, cup, winners, []);
  const next = cup.rounds[cup.rounds.length - 1];
  const t = playerTieIn(next, me);
  if (t) {
    const opp = anyClub(state, t.home === me ? t.away : t.home);
    const where = t.neutral ? `against ${opp.name} at a neutral ground` : t.home === me ? `at home to ${opp.name}` : `away at ${opp.name}`;
    addNews(state, `${cup.name} draw`, `${next.name}: ${where} in week ${next.weeks[0] + 1}.`, 'neutral');
  }
}

function tieLine(state: GameState, t: CupTie): string {
  const h = anyClub(state, t.home).shortName;
  const a = anyClub(state, t.away).shortName;
  const [hg, ag] = aggregate(t);
  return `${h} ${hg}-${ag} ${a}${t.pens ? `, ${anyClub(state, t.winner!).shortName} win ${t.pens} on penalties` : ''}.`;
}

function drawLast16(state: GameState, rng: Rng, cc: ContinentalCup): void {
  const tables = cc.groups.map((g) => computeTable(g));
  const winners = tables.map((t) => t[0].clubId);
  const runners = tables.map((t) => t[1].clubId);
  // Winners meet a runner-up from another group (and another nation where possible), and host the second leg.
  let pairs: [number, number][] = [];
  for (let attempt = 0; attempt < 200; attempt++) {
    const pool = rng.shuffle([...runners]);
    pairs = [];
    let ok = true;
    for (const w of winners) {
      const gi = winners.indexOf(w);
      const pick = pool.findIndex((r) => runners.indexOf(r) !== gi && (attempt > 100 || cc.nationOf[r] !== cc.nationOf[w]));
      if (pick < 0) {
        ok = false;
        break;
      }
      pairs.push([pool[pick], w]);
      pool.splice(pick, 1);
    }
    if (ok) break;
  }
  if (pairs.length !== winners.length) pairs = winners.map((w, i) => [runners[(i + 1) % runners.length], w]);
  cc.knockout.push({
    name: KO_NAMES[0],
    weeks: cc.koSchedule[0],
    ties: pairs.map(([home, away]) => ({ id: state.nextId++, home, away, legs: [], twoLegs: true })),
    byes: [],
  });
  groupStageNews(state, cc, tables);
}

function groupStageNews(state: GameState, cc: ContinentalCup, tables: TableRow[][]): void {
  const me = state.playerClubId;
  if (!cc.nationOf[me]) return;
  const club = state.clubs[me];
  const gi = cc.groups.findIndex((g) => g.clubIds.includes(me));
  const pos = tables[gi].findIndex((r) => r.clubId === me) + 1;
  if (pos <= 2) {
    addMoney(club, 'Prize money', CUPS.continental.reach[0]);
    const t = playerTieIn(cc.knockout[0], me)!;
    const opp = anyClub(state, t.home === me ? t.away : t.home);
    addNews(state, `Into the ${cc.name} last 16!`, `${pos === 1 ? 'Group winners' : 'Through in second place'}, worth ${formatMoney(state, CUPS.continental.reach[0])}. Next: ${opp.name} (${countryName(cc.nationOf[opp.id])}) over two legs.`, 'good');
  } else {
    addNews(state, `Out of the ${cc.name}`, `${club.shortName} finish ${pos === 3 ? 'third' : 'fourth'} in ${cc.groups[gi].name}.`, 'bad');
  }
}

function afterContinentalRound(state: GameState, rng: Rng, cc: ContinentalCup): void {
  const index = cc.knockout.length - 1;
  const round = cc.knockout[index];
  const me = state.playerClubId;
  const club = state.clubs[me];
  const mine = playerTieIn(round, me);
  const winners = round.ties.map((t) => t.winner!);
  if (mine?.winner === me && index < KO_NAMES.length - 1) {
    const prize = CUPS.continental.reach[index + 1];
    addMoney(club, 'Prize money', prize);
    club.fanMood = Math.min(100, club.fanMood + 5);
    addNews(state, `${club.shortName} reach the ${cc.name} ${KO_NAMES[index + 1].toLowerCase()}`, `Worth ${formatMoney(state, prize)} in prize money.`, 'good');
  }
  if (winners.length === 1) {
    cc.winner = winners[0];
    if (cc.winner === me) winContinental(state, cc);
    else {
      const from = countryName(cc.nationOf[cc.winner]);
      addNews(state, `${anyClub(state, cc.winner).name} win the ${cc.name}`, `The ${from === NATIONS[state.nation].name ? '' : `${from} `}club are champions of the continent. ${tieLine(state, round.ties[0])}`, 'neutral');
    }
    return;
  }
  const pool = rng.shuffle([...winners]);
  const next = index + 1;
  const final = next === KO_NAMES.length - 1;
  const ties: CupTie[] = [];
  for (let i = 0; i + 1 < pool.length; i += 2) ties.push({ id: state.nextId++, home: pool[i], away: pool[i + 1], legs: [], twoLegs: !final, neutral: final || undefined });
  cc.knockout.push({ name: KO_NAMES[next], weeks: cc.koSchedule[next], ties, byes: [] });
  const t = playerTieIn(cc.knockout[next], me);
  if (t) {
    const opp = anyClub(state, t.home === me ? t.away : t.home);
    addNews(state, `${cc.name} draw`, `${KO_NAMES[next]}: ${opp.name} (${countryName(cc.nationOf[opp.id])})${final ? ` in the final, week ${cc.koSchedule[next][0] + 1}` : `, first leg ${t.home === me ? 'at home' : 'away'} in week ${cc.koSchedule[next][0] + 1}`}.`, 'neutral');
  }
}

function winContinental(state: GameState, cc: ContinentalCup): void {
  const club = state.clubs[state.playerClubId];
  addMoney(club, 'Prize money', CUPS.continental.champion);
  state.trophies.push(`${cc.name} winners, ${seasonLabel(state.season)}`);
  club.fanMood = 100;
  club.fanbase = Math.round(club.fanbase * 1.15);
  club.reputation = Math.min(100, club.reputation + 8);
  state.boardTrust = 100;
  const seasons = state.season - state.startSeason + 1;
  if (!state.victory) state.victory = { season: state.season, seasons, seen: false };
  addNews(state, `${club.name} are champions of the continent!`, `${state.chairmanName}'s club win the ${cc.name}, ${seasons} season${seasons === 1 ? '' : 's'} after starting out. Winner's bonus: ${formatMoney(state, CUPS.continental.champion)}.`, 'good');
}

export function seasonLabel(season: number): string {
  return `${season}/${String(season + 1).slice(2)}`;
}

/** Lines for the season-end summary. */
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
  if (cc) {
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
