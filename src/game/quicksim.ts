import { cupMatchThisWeek, cupMatchesFor } from './cups';
import { deadlineDayActive, deadlineDayDue } from './deadline';
import { offseasonMatchNow, playerClub, playerGroup, playMidweek, playOffseasonMatch, playOffseasonWeek, playWeek } from './engine';
import { offseasonOver } from './offseason';
import { computeTable } from './league';
import type { GameState, MatchResult } from './types';

/** Why quick sim can't (or shouldn't) play another week. */
export type SimStop =
  | { kind: 'seasonEnd' }
  | { kind: 'leagueOver' }
  | { kind: 'career' }
  | { kind: 'decision' }
  | { kind: 'board' }
  | { kind: 'deadlineDue' }
  | { kind: 'deadlineActive' }
  | { kind: 'alerts'; titles: string[] };

/** Something needs the chairman before the next week can be played. */
export function simStop(state: GameState): SimStop | null {
  if (state.career || (state.victory && !state.victory.seen)) return { kind: 'career' };
  // The off-season weeks can be simmed too; only the start of the next season waits for the chairman.
  if (state.phase !== 'season' && offseasonOver(state)) return { kind: 'seasonEnd' };
  if (state.events?.pending) return { kind: 'decision' };
  if (state.resignRequest) return { kind: 'board' };
  if (state.alerts?.length) return { kind: 'alerts', titles: state.alerts.map((a) => a.title) };
  if (deadlineDayActive(state)) return { kind: 'deadlineActive' };
  if (deadlineDayDue(state)) return { kind: 'deadlineDue' };
  return null;
}

export function stopText(s: SimStop): string {
  switch (s.kind) {
    case 'seasonEnd':
      return 'The off-season is over. Start the new season from the home screen.';
    case 'leagueOver':
      return 'The league season is over. Carry on through the off-season?';
    case 'career':
      return 'Your career has reached a turning point.';
    case 'decision':
      return 'A club decision needs your answer.';
    case 'board':
      return 'The board wants a word.';
    case 'deadlineDue':
      return 'Transfer deadline day is at the end of this week.';
    case 'deadlineActive':
      return 'Deadline day is under way.';
    case 'alerts':
      return s.titles.join(' · ');
  }
}

/** One line of the quick sim feed. */
export interface SimWeek {
  /** 1-based week number that was played. */
  week: number;
  cup: { result: MatchResult; label: string } | null;
  /** Every cup, playoff or continental match the club played that week (an off-season week can have two). */
  cups: { result: MatchResult; label: string }[];
  league: MatchResult | null;
  /** League position after the week, 0 before any match. */
  position: number;
  groupResults: MatchResult[];
}

/** Plays one whole week without the match screens: the midweek cup tie, then the weekend. */
export function simWeek(state: GameState): SimWeek {
  const week = state.week + 1;
  if (state.phase === 'seasonEnd') return simOffseasonWeek(state);
  let cup: SimWeek['cup'] = null;
  const tie = cupMatchThisWeek(state);
  if (tie) {
    const r = playMidweek(state);
    if (r.playerMatch) cup = { result: r.playerMatch, label: tie.label };
    else {
      const played = cupMatchesFor(state).find((m) => m.week === tie.week && m.home === tie.home && m.played);
      if (played) cup = { result: { home: played.home, away: played.away, homeGoals: played.homeGoals ?? 0, awayGoals: played.awayGoals ?? 0 } as MatchResult, label: tie.label };
    }
  }
  const report = playWeek(state);
  const club = playerClub(state);
  const table = state.phase === 'season' ? computeTable(playerGroup(state)) : [];
  const idx = table.findIndex((r) => r.clubId === club.id);
  return {
    week,
    cup,
    cups: cup ? [cup] : [],
    league: report.playerMatch,
    position: state.phase === 'season' ? (idx >= 0 && table[idx].played > 0 ? idx + 1 : 0) : (state.lastSeasonSummary?.position ?? 0),
    groupResults: report.groupResults,
  };
}

/** One off-season week: the club's playoff or continental matches, then the week for everyone. */
function simOffseasonWeek(state: GameState): SimWeek {
  const week = state.week + 1;
  const start = state.week;
  const cups: SimWeek['cups'] = [];
  const groupResults: MatchResult[] = [];
  while (state.phase === 'seasonEnd' && state.week === start && !offseasonOver(state)) {
    const m = offseasonMatchNow(state);
    const r = m ? playOffseasonMatch(state) : playOffseasonWeek(state);
    if (m && r.playerMatch) cups.push({ result: r.playerMatch, label: m.label });
    groupResults.push(...r.groupResults);
  }
  return { week, cup: cups[0] ?? null, cups, league: null, position: state.lastSeasonSummary?.position ?? 0, groupResults: groupResults.slice(0, 24) };
}
