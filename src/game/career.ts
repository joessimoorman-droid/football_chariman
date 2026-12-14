// Records kept along the way for the career summary: who played most, who
// scored most, the biggest win, the record crowd, and how far the club came.
// Saves from before these records existed build what they can from the club's
// league history and transfer log, and start counting the rest from now.

import { cupStatus } from './cups';
import type { CareerRecord, CareerSeasonLog, Club, GameState, MatchResult, TransferRecord } from './types';

function club(state: GameState): Club {
  return state.clubs[state.playerClubId];
}

function seasonLabel(season: number): string {
  return `${season}/${String(season + 1).slice(2)}`;
}

/** The career record, created on first use for older saves. */
export function careerRecord(state: GameState): CareerRecord {
  if (!state.record) state.record = { seasons: [], players: {} };
  return state.record;
}

/** Day one, for a brand new career. */
export function startRecord(state: GameState, tier: number): void {
  const c = club(state);
  state.record = {
    start: { season: state.season, tier, reputation: c.reputation, fanbase: c.fanbase, capacity: c.stadiumCapacity },
    seasons: [],
    players: {},
  };
}

/** Called for every match the chairman's club plays, league or cup. */
export function recordMatch(state: GameState, m: MatchResult, competition?: string, neutral = false): void {
  const r = careerRecord(state);
  const me = state.playerClubId;
  const home = m.home === me;
  const us = home ? m.homeGoals : m.awayGoals;
  const them = home ? m.awayGoals : m.homeGoals;
  const oppId = home ? m.away : m.home;
  const opponent = state.clubs[oppId]?.name ?? state.continental?.foreignClubs[oppId]?.name ?? 'Unknown';
  const best = r.biggestWin;
  if (us > them && (!best || us - them > best.us - best.them || (us - them === best.us - best.them && us > best.us))) {
    r.biggestWin = { us, them, opponent, competition: competition ?? 'League', season: state.season };
  }
  if (home && !neutral && m.attendance > (r.recordCrowd?.attendance ?? 0)) {
    r.recordCrowd = { attendance: m.attendance, opponent, season: state.season };
  }
  const balance = club(state).finances.balance;
  if (balance > (r.peakBalance?.amount ?? 0)) r.peakBalance = { amount: balance, season: state.season };
}

/** At the end of the league season: the top scorer and the best player. */
export function recordSeasonEnd(state: GameState): void {
  const r = careerRecord(state);
  const squad = Object.values(state.players).filter((p) => p.clubId === state.playerClubId && !p.academy);
  const scorer = [...squad].sort((a, b) => b.seasonGoals - a.seasonGoals)[0];
  const regulars = squad.filter((p) => p.seasonApps >= 10);
  const best = [...regulars].sort((a, b) => b.seasonRatingSum / b.seasonApps - a.seasonRatingSum / a.seasonApps)[0];
  const entry: CareerSeasonLog = {
    season: state.season,
    topScorer: scorer && scorer.seasonGoals > 0 ? { name: `${scorer.firstName} ${scorer.lastName}`, goals: scorer.seasonGoals } : undefined,
    bestPlayer: best ? { name: `${best.firstName} ${best.lastName}`, avg: Math.round((best.seasonRatingSum / best.seasonApps) * 10) / 10 } : undefined,
    cups: cupLines(state),
  };
  r.seasons = r.seasons.filter((s) => s.season !== state.season);
  r.seasons.push(entry);
}

/**
 * Before the next season starts, once the continental cup is over: add the
 * season's appearances and goals to each player's totals, and update the cup
 * lines now that the continental cup has been played.
 */
export function recordSeasonRollover(state: GameState): void {
  const r = careerRecord(state);
  for (const p of Object.values(state.players)) {
    if (p.clubId !== state.playerClubId || p.academy || p.seasonApps <= 0) continue;
    const t = (r.players[p.id] ??= { name: `${p.firstName} ${p.lastName}`, position: p.positions[0], apps: 0, goals: 0, seasons: 0 });
    t.name = `${p.firstName} ${p.lastName}`;
    t.position = p.positions[0];
    t.apps += p.seasonApps;
    t.goals += p.seasonGoals;
    t.seasons += 1;
  }
  const entry = r.seasons.find((s) => s.season === state.season);
  if (entry) entry.cups = cupLines(state);
}

/** One line per cup the club entered this season. */
function cupLines(state: GameState): string[] {
  const me = state.playerClubId;
  const out: string[] = [];
  if (state.cup && state.cup.season === state.season && state.cup.entrants.includes(me)) out.push(`${state.cup.name}: ${cupStatus(state, 'cup')}`);
  const cc = state.continental;
  if (cc && cc.season === state.season && cc.nationOf[me]) out.push(`${cc.name}: ${cupStatus(state, 'continental')}`);
  return out;
}

// ---------- the summary itself ----------

export interface SeasonRow {
  season: string;
  tier: number;
  league: string;
  position: number;
  /** Still being played. */
  live: boolean;
  outcome: 'promoted' | 'relegated' | 'champions' | 'stayed' | 'playing';
  topScorer?: string;
  cups: string[];
  income?: number;
  spend?: number;
}

export interface LegendRow {
  name: string;
  position: string;
  apps: number;
  goals: number;
  seasons: number;
  /** Still at the club. */
  current: boolean;
}

export interface CareerReport {
  seasons: number;
  startSeason: number;
  startTier: number;
  bestTier: number;
  currentTier: number;
  promotions: number;
  relegations: number;
  titles: string[];
  table: SeasonRow[];
  appearances: LegendRow[];
  scorers: LegendRow[];
  signings: TransferRecord[];
  sales: TransferRecord[];
  spent: number;
  received: number;
  growth: { label: string; from?: number; to: number; money?: boolean }[];
  biggestWin?: string;
  recordCrowd?: string;
  peakBalance?: { amount: number; season: string };
  firstTitle?: string;
}

/** Everything the career summary shows, from the save as it is now. */
export function careerReport(state: GameState, currentTier: number, currentLeague: string, currentPosition: number): CareerReport {
  const c = club(state);
  const r = careerRecord(state);
  const history = c.history.filter((h) => h.season >= state.startSeason);
  const log = new Map(r.seasons.map((s) => [s.season, s]));
  const money = new Map(c.finances.history.map((h) => [h.season, h]));
  const startTier = r.start?.tier ?? history[0]?.tier ?? currentTier;

  const table: SeasonRow[] = history.map((h, i) => {
    const nextTier = history[i + 1]?.tier ?? (i === history.length - 1 ? currentTierAfter(state, h.season, currentTier) : h.tier);
    const l = log.get(h.season);
    const f = money.get(h.season);
    return {
      season: seasonLabel(h.season),
      tier: h.tier,
      league: h.group,
      position: h.position,
      live: false,
      outcome: h.tier === 1 && h.position === 1 ? 'champions' : nextTier < h.tier ? 'promoted' : nextTier > h.tier ? 'relegated' : 'stayed',
      topScorer: l?.topScorer ? `${l.topScorer.name} (${l.topScorer.goals})` : undefined,
      cups: l?.cups ?? [],
      income: f?.income,
      spend: f?.spend,
    };
  });
  const finishedThisSeason = history.some((h) => h.season === state.season);
  if (!finishedThisSeason && state.phase === 'season') {
    const squad = Object.values(state.players).filter((p) => p.clubId === c.id && !p.academy);
    const top = [...squad].sort((a, b) => b.seasonGoals - a.seasonGoals)[0];
    table.push({
      season: seasonLabel(state.season),
      tier: currentTier,
      league: currentLeague,
      position: currentPosition,
      live: true,
      outcome: 'playing',
      topScorer: top && top.seasonGoals > 0 ? `${top.firstName} ${top.lastName} (${top.seasonGoals})` : undefined,
      cups: cupLines(state),
    });
  }

  // Totals so far, plus the season under way for players still at the club.
  const totals = new Map<number, LegendRow>();
  for (const [id, t] of Object.entries(r.players)) totals.set(Number(id), { ...t, current: false });
  for (const p of Object.values(state.players)) {
    if (p.clubId !== c.id || p.academy) continue;
    const t = totals.get(p.id) ?? { name: `${p.firstName} ${p.lastName}`, position: p.positions[0], apps: 0, goals: 0, seasons: 0, current: true };
    t.current = true;
    t.name = `${p.firstName} ${p.lastName}`;
    if (p.seasonApps > 0) {
      t.apps += p.seasonApps;
      t.goals += p.seasonGoals;
      t.seasons += 1;
    }
    totals.set(p.id, t);
  }
  const legends = [...totals.values()].filter((t) => t.apps > 0);
  const appearances = [...legends].sort((a, b) => b.apps - a.apps || b.goals - a.goals).slice(0, 5);
  const scorers = legends.filter((t) => t.goals > 0).sort((a, b) => b.goals - a.goals || a.apps - b.apps).slice(0, 5);

  const ins = state.transferLog.filter((t) => t.direction === 'in');
  const outs = state.transferLog.filter((t) => t.direction === 'out');
  const signings = [...ins].filter((t) => t.fee > 0).sort((a, b) => b.fee - a.fee).slice(0, 3);
  const sales = [...outs].filter((t) => t.fee > 0).sort((a, b) => b.fee - a.fee).slice(0, 3);

  const tiers = [currentTier, ...history.map((h) => h.tier)];
  const promotions = state.trophies.filter((t) => t.startsWith('Promotion')).length;
  const relegations = table.filter((s) => s.outcome === 'relegated').length;
  const titles = state.trophies.filter((t) => !t.startsWith('Promotion'));

  const growth: CareerReport['growth'] = [
    { label: 'Fans', from: r.start?.fanbase, to: c.fanbase },
    { label: 'Ground capacity', from: r.start?.capacity, to: c.stadiumCapacity },
    { label: 'Reputation', from: r.start?.reputation, to: c.reputation },
    { label: 'Bank balance', to: c.finances.balance, money: true },
  ];

  const seasons = state.season - state.startSeason + (state.phase === 'seasonEnd' ? 1 : 0);
  const w = r.biggestWin;
  const crowd = r.recordCrowd;
  return {
    seasons,
    startSeason: state.startSeason,
    startTier,
    bestTier: Math.min(...tiers),
    currentTier,
    promotions,
    relegations,
    titles,
    table,
    appearances,
    scorers,
    signings,
    sales,
    spent: ins.reduce((s, t) => s + t.fee, 0),
    received: outs.reduce((s, t) => s + t.fee, 0),
    growth,
    biggestWin: w ? `${w.us}-${w.them} v ${w.opponent} (${w.competition}, ${seasonLabel(w.season)})` : undefined,
    recordCrowd: crowd ? `${crowd.attendance.toLocaleString('en-GB')} v ${crowd.opponent} (${seasonLabel(crowd.season)})` : undefined,
    peakBalance: r.peakBalance ? { amount: r.peakBalance.amount, season: seasonLabel(r.peakBalance.season) } : undefined,
    firstTitle: titles[0],
  };
}

/** The tier the club plays in after the given season, if that season is the last finished one. */
function currentTierAfter(state: GameState, season: number, currentTier: number): number {
  // During the summer the club's new league is already known.
  if (state.phase === 'seasonEnd' && season === state.season && state.pendingGroups) {
    const g = state.groups.find((x) => state.pendingGroups![x.id]?.includes(state.playerClubId));
    if (g) return g.tier;
  }
  return currentTier;
}
