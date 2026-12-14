import type { GameState, Player, PlayerSeason, PlayerStint } from './types';

// Every player's career, one row per club per season. Rows are written when a
// player turns out for a different club than the one his open stats belong
// to (a transfer, a loan) and for everyone at the end of each season. The
// open stats are always the season totals (seasonApps and friends) minus the
// rows already written this season, so nothing else in the game has to know
// about history. Saves from before this start recording from the current
// season: whatever a player did earlier this season counts for the club he is
// at when the history starts.

interface Place {
  club: number;
  name?: string;
  tier: number;
  loan?: 1;
}

function tierOf(state: GameState, clubId: number): number {
  return state.groups.find((g) => g.clubIds.includes(clubId))?.tier ?? 0;
}

/** Where a player is playing right now, or null for free agents and academy youngsters at home. */
function placeOf(state: GameState, p: Player): Place | null {
  if (p.loan) {
    if (p.loan.clubId > 0) return { club: p.loan.clubId, tier: tierOf(state, p.loan.clubId), loan: 1 };
    return { club: 0, name: p.loan.clubName, tier: p.loan.tier || 6, loan: 1 };
  }
  if (p.academy) return null;
  if (p.clubId > 0 && state.clubs[p.clubId]) return { club: p.clubId, tier: tierOf(state, p.clubId) };
  if (p.abroadClub) return { club: 0, name: p.abroadClub, tier: p.abroadTier ?? 0 };
  return null;
}

function samePlace(a: Place | PlayerStint, b: Place): boolean {
  return a.club === b.club && (a.name ?? '') === (b.name ?? '') && !!a.loan === !!b.loan;
}

/** Stats not yet written to a row this season: the season totals minus this season's rows. */
export function openStats(p: Player, season: number): { apps: number; goals: number; assists: number; ratingSum: number } {
  let apps = p.seasonApps;
  let goals = p.seasonGoals;
  let assists = p.seasonAssists;
  let ratingSum = p.seasonRatingSum;
  for (const r of p.seasons ?? []) {
    if (r.s !== season) continue;
    apps -= r.a;
    goals -= r.g;
    assists -= r.as ?? 0;
    ratingSum -= ((r.r ?? 0) / 100) * r.a;
  }
  return { apps: Math.max(0, apps), goals: Math.max(0, goals), assists: Math.max(0, assists), ratingSum: Math.max(0, ratingSum) };
}

function rowFor(stint: PlayerStint, stats: ReturnType<typeof openStats>): PlayerSeason {
  const row: PlayerSeason = { s: stint.s, c: stint.club, t: stint.tier, a: stats.apps, g: stats.goals };
  if (stint.name) row.n = stint.name;
  if (stats.assists) row.as = stats.assists;
  if (stats.apps) row.r = Math.round((stats.ratingSum / stats.apps) * 100);
  if (stint.loan) row.l = 1;
  return row;
}

function closeStint(state: GameState, p: Player): void {
  const st = p.stint;
  if (!st) return;
  p.stint = undefined;
  // A stint left over from an earlier season had its stats reset already.
  if (st.s !== state.season) return;
  (p.seasons ??= []).push(rowFor(st, openStats(p, st.s)));
}

/**
 * Call before adding match stats to a player: if he now plays somewhere else
 * than his open stats belong to, those stats are written to a row first.
 */
export function noteStint(state: GameState, p: Player): void {
  // Foreign continental players are not in state.players and keep no history.
  if (state.players[p.id] !== p) return;
  const place = placeOf(state, p);
  const st = p.stint;
  if (st && st.s === state.season && place && samePlace(st, place)) return;
  closeStint(state, p);
  if (place) p.stint = { s: state.season, ...place };
}

export function noteStints(state: GameState, players: Iterable<Player>): void {
  for (const p of players) noteStint(state, p);
}

/** Writes this season's rows for every player. Call once, before season stats are reset. */
export function closeSeasonHistory(state: GameState): void {
  for (const p of Object.values(state.players)) {
    noteStint(state, p);
    closeStint(state, p);
  }
}

/** A player's history, with the season in progress at the end (marked current). */
export function careerRows(state: GameState, p: Player): (PlayerSeason & { current?: boolean })[] {
  const rows: (PlayerSeason & { current?: boolean })[] = (p.seasons ?? []).map((r) => (r.s === state.season ? { ...r, current: true } : r));
  if (state.players[p.id] !== p) return rows;
  const place = placeOf(state, p);
  const st = p.stint && p.stint.s === state.season ? p.stint : null;
  // The open stint, or where he is now if he has not played since moving there.
  const open = st && (!place || samePlace(st, place)) ? st : place ? { s: state.season, ...place } : null;
  const stats = openStats(p, state.season);
  if (st && open !== st && (stats.apps > 0 || !rows.some((r) => r.s === state.season))) rows.push({ ...rowFor(st, stats), current: true });
  // Open stats belong to the stint; with no stint yet (an older save) they count for where he is now.
  if (open) rows.push({ ...rowFor(open, open === st || !st ? stats : { apps: 0, goals: 0, assists: 0, ratingSum: 0 }), current: true });
  return rows;
}

/** Totals over a list of rows. Average rating is per appearance. */
export function careerTotals(rows: PlayerSeason[]): { apps: number; goals: number; assists: number; avg: number | null } {
  let apps = 0;
  let goals = 0;
  let assists = 0;
  let sum = 0;
  for (const r of rows) {
    apps += r.a;
    goals += r.g;
    assists += r.as ?? 0;
    sum += ((r.r ?? 0) / 100) * r.a;
  }
  return { apps, goals, assists, avg: apps ? sum / apps : null };
}
