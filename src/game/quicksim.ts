import { cupMatchThisWeek, cupMatchesFor } from './cups';
import { deadlineDayActive, deadlineDayDue } from './deadline';
import { playerClub, playerGroup, playMidweek, playWeek } from './engine';
import { computeTable } from './league';
import type { GameState, MatchResult } from './types';

/** Why quick sim can't (or shouldn't) play another week. */
export type SimStop =
  | { kind: 'seasonEnd' }
  | { kind: 'career' }
  | { kind: 'decision' }
  | { kind: 'board' }
  | { kind: 'deadlineDue' }
  | { kind: 'deadlineActive' }
  | { kind: 'alerts'; titles: string[] };

/** Something needs the chairman before the next week can be played. */
export function simStop(state: GameState): SimStop | null {
  if (state.career || (state.victory && !state.victory.seen)) return { kind: 'career' };
  if (state.phase !== 'season') return { kind: 'seasonEnd' };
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
      return 'The season is over.';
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
  league: MatchResult | null;
  /** League position after the week, 0 before any match. */
  position: number;
  groupResults: MatchResult[];
}

/** Plays one whole week without the match screens: the midweek cup tie, then the weekend. */
export function simWeek(state: GameState): SimWeek {
  const week = state.week + 1;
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
    league: report.playerMatch,
    position: state.phase === 'season' ? (idx >= 0 && table[idx].played > 0 ? idx + 1 : 0) : (state.lastSeasonSummary?.position ?? 0),
    groupResults: report.groupResults,
  };
}
