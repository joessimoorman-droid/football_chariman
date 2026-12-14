import type { ContinentalCup, GameState } from './types';

// The off-season: a run of weeks between the last league week and the next
// pre-season. The promotion playoffs and the Continental Champions Cup are
// played in it, and every club's time passes: building work, scouting, wages
// and injuries carry on week by week whether or not the club has a match.
//
// Off-season weeks carry on the season's week count, so week numbers in the
// news and finances keep going up: week 0 of the off-season is
// state.seasonWeeks.

export const OFFSEASON_WEEKS = 12;

/**
 * The off-season week each continental matchday is played in: qualifying over
 * two weeks, the six group games two a week (midweek and weekend), then a week
 * for every knockout leg and the final last.
 */
const CC_STEP_WEEK = [0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9, 10, 11];

export function continentalStepWeek(step: number): number {
  return CC_STEP_WEEK[Math.min(step, CC_STEP_WEEK.length - 1)];
}

/** 0-based week of the off-season, or -1 during the league season. */
export function offWeek(state: GameState): number {
  return state.phase === 'seasonEnd' ? state.week - state.seasonWeeks : -1;
}

/** Every off-season week has been played: the next season can start. */
export function offseasonOver(state: GameState): boolean {
  return state.phase === 'seasonEnd' && offWeek(state) >= OFFSEASON_WEEKS;
}

/** Off-season weeks still to play. */
export function offseasonWeeksLeft(state: GameState): number {
  return state.phase === 'seasonEnd' ? Math.max(0, OFFSEASON_WEEKS - offWeek(state)) : 0;
}

/** The club is in this continental cup and has not been knocked out yet. */
export function stillInContinental(cc: ContinentalCup, clubId: number): boolean {
  if (cc.step >= CC_STEP_WEEK.length || !cc.nationOf[clubId]) return false;
  const inTie = (t: { home: number; away: number }) => t.home === clubId || t.away === clubId;
  for (const r of cc.knockout) for (const t of r.ties) if (inTie(t) && t.winner !== undefined && t.winner !== clubId) return false;
  // Once the last 16 is drawn, a club in the groups without a tie in it went out there.
  if (cc.knockout.length > 1 && !cc.knockout[1].ties.some(inTie)) return false;
  return true;
}
