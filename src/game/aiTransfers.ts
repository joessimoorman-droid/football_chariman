import { SQUAD, TIER_QUALITY, wageFor } from './config';
import { NATIONS } from './nations';
import { aiYouthPlayer } from './academy';
import { fullName, setExpectations, SQUAD_TEMPLATE } from './players';
import { lineOf } from './positions';
import type { Rng } from './rng';
import { playerValue, refillClub, SUMMER_WINDOW_WEEKS, winterStart, WINTER_WINDOW_WEEKS } from './transfers';
import type { GameState, LeagueTransfer, Player, Position } from './types';

// Transfers between the clubs the game runs itself. In every window each AI
// club now and then looks for an upgrade in one position: a free agent, a
// player another club has listed, or a good player at a club in a lower
// division. Moves only change clubId, so player histories pick them up like
// any other move (see playerHistory.ts). The summer batch runs at the start of
// the new season, after last season's history rows are written, so a summer
// signing never shows as an empty row for the season he did not play in.

/** Chance an AI club goes shopping in a given in-season window week. */
const WEEKLY_CHANCE = 0.06;
/** Chance an AI club makes a move in the summer batch. */
const SUMMER_CHANCE = 0.5;
/** The feed keeps this season's moves and last season's. */
const FEED_SEASONS = 2;

/** In-season window weeks for AI clubs. Unlike the chairman's window it ignores the continental freeze. */
function inSeasonWindow(state: GameState): boolean {
  if (state.phase !== 'season') return false;
  if (state.week < SUMMER_WINDOW_WEEKS) return true;
  const w = winterStart(state);
  return state.week >= w && state.week < w + WINTER_WINDOW_WEEKS;
}

function tiers(state: GameState): Map<number, number> {
  const m = new Map<number, number>();
  for (const g of state.groups) for (const id of g.clubIds) m.set(id, g.tier);
  return m;
}

function qualityOf(state: GameState, tier: number): number {
  return TIER_QUALITY[tier] + NATIONS[state.nation].strength;
}

/** Players an AI club can buy or sign: at another AI club, or a free agent at home. */
function available(state: GameState, p: Player): boolean {
  if (p.academy || p.loan || p.abroadClub) return false;
  if (p.clubId === state.playerClubId) return false;
  if (p.clubId === 0) return p.region === state.nation;
  return !!state.clubs[p.clubId] && !state.clubs[p.clubId].isPlayer;
}

function logMove(state: GameState, t: LeagueTransfer): void {
  (state.leagueTransfers ??= []).unshift(t);
  const oldest = t.season - FEED_SEASONS + 1;
  while (state.leagueTransfers.length && state.leagueTransfers[state.leagueTransfers.length - 1].season < oldest) state.leagueTransfers.pop();
}

/** Move a player to an AI club and log it. Fee 0 for free agents. */
function completeMove(state: GameState, rng: Rng, p: Player, toId: number, fee: number, season = state.season, week = state.week): void {
  const fromId = p.clubId;
  const fromName = fromId > 0 ? state.clubs[fromId].name : 'Free agent';
  p.clubId = toId;
  p.movedSeason = season;
  p.listed = false;
  p.freeSince = undefined;
  p.transferRequest = undefined;
  p.sellOnPct = undefined;
  p.releaseClause = undefined;
  p.contractYears = rng.int(2, 4);
  p.wage = Math.round(wageFor(p.rating) * rng.range(0.9, 1.15));
  p.morale = Math.max(p.morale, 70);
  p.recentStarts = 0;
  const tier = state.groups.find((g) => g.clubIds.includes(toId))?.tier ?? 0;
  logMove(state, { season, week, playerId: p.id, playerName: fullName(p), position: p.positions[0], rating: p.rating, fromId, fromName, toId, toName: state.clubs[toId].name, fee, tier });
}

/** Keep a buying club's squad to a sensible size: its weakest player leaves on a free. */
function trimSquad(state: GameState, squad: Player[]): void {
  if (squad.length <= SQUAD.size + 2) return;
  const out = squad.filter((p) => !p.loan && !p.academy).sort((a, b) => a.rating - b.rating)[0];
  if (!out) return;
  out.clubId = 0;
  out.listed = false;
  out.contractYears = 0;
  out.freeSince = state.season;
  squad.splice(squad.indexOf(out), 1);
}

/** What one AI club does when it goes shopping. Returns the move, or null if nobody fitted. */
function shop(state: GameState, rng: Rng, clubId: number, tierOf: Map<number, number>, squads: Map<number, Player[]>, free: Player[], moved: Set<number>, season: number, week: number): Player | null {
  const tier = tierOf.get(clubId) ?? 5;
  const q = qualityOf(state, tier);
  const squad = squads.get(clubId) ?? [];
  if (squad.length === 0) return null;
  // The position to strengthen: one of the weaker players' positions.
  const weak = [...squad].filter((p) => !p.loan).sort((a, b) => a.rating - b.rating).slice(0, 6);
  if (!weak.length) return null;
  const pos: Position = rng.pick(weak).positions[0];
  const atPos = squad.filter((p) => p.positions[0] === pos && !p.loan);
  // A club short of a full squad takes anyone decent; otherwise it wants an upgrade.
  const short = squad.length < SQUAD.size;
  const floor = short ? q - 8 : Math.max(Math.min(...atPos.map((p) => p.rating)) + 2, q - 5);
  const ceil = q + 6;

  // Nobody moves twice in one season.
  const fits = (p: Player) => p.positions[0] === pos && p.rating >= floor && p.rating <= ceil && !moved.has(p.id) && p.movedSeason !== season && p.age <= 33;
  const options: Player[] = [];
  const weights: number[] = [];
  for (const p of free) {
    if (p.clubId !== 0 || !fits(p)) continue;
    options.push(p);
    weights.push(1.5);
  }
  for (const [otherId, other] of squads) {
    if (otherId === clubId) continue;
    const otherTier = tierOf.get(otherId) ?? 5;
    // Clubs buy from their own division only when the player is listed, and never from a division above.
    if (otherTier < tier) continue;
    // Don't strip a selling club bare.
    if (other.length <= SQUAD.minSize) continue;
    for (const p of other) {
      if (p.loan || p.academy || !fits(p)) continue;
      if (p.listed) {
        options.push(p);
        weights.push(otherTier > tier ? 2 : 1.5);
      } else if (otherTier > tier) {
        // Lower-division clubs sell their best players to step up.
        options.push(p);
        weights.push(p.transferRequest ? 2 : 0.6);
      }
    }
  }
  if (!options.length) return null;
  // Better players are more sought after.
  const scored = weights.map((w, i) => w * (1 + Math.max(0, options[i].rating - floor) / 6));
  const p = rng.weighted(options, scored);
  const fromId = p.clubId;
  const fee = fromId === 0 ? 0 : Math.round(playerValue(p) * (p.listed ? 0.8 : 1.15) * rng.range(0.9, 1.1));
  completeMove(state, rng, p, clubId, fee, season, week);
  moved.add(p.id);
  squad.push(p);
  if (fromId > 0) {
    const from = squads.get(fromId)!;
    from.splice(from.indexOf(p), 1);
    const before = new Set(from.map((x) => x.id));
    refillClub(state, rng, fromId, pos);
    for (const x of Object.values(state.players)) if (x.clubId === fromId && !x.academy && !before.has(x.id)) from.push(x);
    setExpectations(from);
  } else free.splice(free.indexOf(p), 1);
  trimSquad(state, squad);
  setExpectations(squad);
  return p;
}

function runMarket(state: GameState, rng: Rng, chance: number, season: number, week: number): LeagueTransfer[] {
  const tierOf = tiers(state);
  const squads = new Map<number, Player[]>();
  const free: Player[] = [];
  for (const id of tierOf.keys()) if (!state.clubs[id].isPlayer) squads.set(id, []);
  for (const p of Object.values(state.players)) {
    if (!available(state, p)) continue;
    if (p.clubId === 0) free.push(p);
    else squads.get(p.clubId)?.push(p);
  }
  // Loanees from the chairman's club count towards a squad's size but can't be sold.
  for (const p of Object.values(state.players)) if (p.loan && p.loan.clubId > 0) squads.get(p.loan.clubId)?.push(p);
  const before = new Set(state.leagueTransfers ?? []);
  const moved = new Set<number>();
  for (const id of rng.shuffle([...squads.keys()])) {
    if (rng.chance(chance)) shop(state, rng, id, tierOf, squads, free, moved, season, week);
    // In the summer, clubs short of a full squad keep shopping.
    if (chance === SUMMER_CHANCE) {
      for (let i = 0; i < 4 && (squads.get(id)?.length ?? 0) < SQUAD.size; i++) if (!shop(state, rng, id, tierOf, squads, free, moved, season, week)) break;
    }
  }
  return (state.leagueTransfers ?? []).filter((t) => !before.has(t));
}

/** A week of the in-season windows. Returns the moves made. */
export function aiTransferWeek(state: GameState, rng: Rng): LeagueTransfer[] {
  if (!inSeasonWindow(state)) return [];
  return runMarket(state, rng, WEEKLY_CHANCE, state.season, state.week);
}

/**
 * The summer's moves between AI clubs, at the start of a new season. Clubs
 * still short of a playable squad afterwards bring through extra youngsters.
 */
export function aiSummerTransfers(state: GameState, rng: Rng): LeagueTransfer[] {
  const moves = runMarket(state, rng, SUMMER_CHANCE, state.season, 0);
  const counts = new Map<number, Player[]>();
  for (const p of Object.values(state.players)) if (p.clubId > 0 && !p.academy) (counts.get(p.clubId) ?? counts.set(p.clubId, []).get(p.clubId)!).push(p);
  for (const g of state.groups) {
    for (const id of g.clubIds) {
      if (state.clubs[id].isPlayer) continue;
      const squad = counts.get(id) ?? [];
      if (squad.length >= SQUAD.minSize) continue;
      while (squad.length < SQUAD.minSize) squad.push(aiYouthPlayer(state, rng, id, neededPosition(squad, rng)));
      setExpectations(squad);
    }
  }
  return moves;
}

const LINE_TARGET: Record<string, number> = { GK: 2, DEF: 8, MID: 7, ATT: 5 };

/** A position in the line a squad is shortest of. */
function neededPosition(squad: Player[], rng: Rng): Position {
  const counts: Record<string, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const p of squad) counts[lineOf(p.positions[0])]++;
  const line = Object.keys(LINE_TARGET).sort((a, b) => counts[a] / LINE_TARGET[a] - counts[b] / LINE_TARGET[b])[0];
  return rng.pick(SQUAD_TEMPLATE.filter((p) => lineOf(p) === line));
}

/**
 * Signs a home free agent for an AI club's gap at this position (or another
 * in the same line), or returns null when nobody fits. Prefers the best
 * player the club can get at its level.
 */
export function signFreeAgentFor(state: GameState, rng: Rng, clubId: number, pos: Position, quality: number, season: number, week = 0): Player | null {
  const ok = (p: Player) => p.clubId === 0 && p.movedSeason !== season && !p.abroadClub && !p.academy && p.region === state.nation && p.age <= 33 && p.rating >= quality - 8 && p.rating <= quality + 5;
  const all = Object.values(state.players).filter(ok);
  let options = all.filter((p) => p.positions[0] === pos);
  if (!options.length) options = all.filter((p) => lineOf(p.positions[0]) === lineOf(pos));
  if (!options.length) return null;
  options.sort((a, b) => b.rating - a.rating);
  const p = rng.pick(options.slice(0, 3));
  completeMove(state, rng, p, clubId, 0, season, week);
  return p;
}

/** One line for the news: moves involving a club in the given group. */
export function transferNewsLine(moves: LeagueTransfer[], clubIds: number[]): string | null {
  const ids = new Set(clubIds);
  const mine = moves.filter((t) => ids.has(t.toId) || ids.has(t.fromId));
  if (!mine.length) return null;
  return mine
    .slice(0, 6)
    .map((t) => (t.fromId ? `${t.playerName} joins ${t.toName} from ${t.fromName}.` : `${t.toName} sign free agent ${t.playerName}.`))
    .join(' ') + (mine.length > 6 ? ` And ${mine.length - 6} more.` : '');
}
