import { describe, expect, it } from 'vitest';
import { clearAlerts } from '../alerts';
import { deadlineDayActive, deadlineDayDue, DEADLINE_HOURS, endDeadlineDay, playDeadlineHour, skipDeadlineDay, startDeadlineDay } from '../deadline';
import { answerEvent } from '../events';
import { migrate, playWeek, refuseResignation, startSeason } from '../engine';
import { simStop, simWeek } from '../quicksim';
import { OFFSEASON_WEEKS, offseasonOver } from '../offseason';
import { askingPrice, SUMMER_WINDOW_WEEKS, setListed, windowOpen, winterStart } from '../transfers';
import type { GameState } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(seed = 42): GameState {
  const state = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(state);
  return state;
}

/** Answers whatever quick sim stopped for, the way a chairman would. */
function handle(s: GameState): void {
  const stop = simStop(s);
  if (!stop) return;
  if (stop.kind === 'decision') answerEvent(s, 0);
  else if (stop.kind === 'board') refuseResignation(s);
  else if (stop.kind === 'alerts') clearAlerts(s);
  else if (stop.kind === 'deadlineDue') skipDeadlineDay(s);
}

describe('quick sim', () => {
  it('plays a whole season and the off-season after it, stopping for every event, and ends before the next season', () => {
    const s = newGame(7);
    const stops = new Set<string>();
    let weeks = 0;
    for (let i = 0; i < 400 && simStop(s)?.kind !== 'seasonEnd'; i++) {
      const stop = simStop(s);
      if (stop) {
        stops.add(stop.kind);
        handle(s);
        continue;
      }
      const row = simWeek(s);
      expect(row.week).toBe(++weeks);
      if (s.phase === 'seasonEnd') expect(row.league).toBeNull();
    }
    expect(s.phase).toBe('seasonEnd');
    expect(offseasonOver(s)).toBe(true);
    expect(weeks).toBe(s.seasonWeeks + OFFSEASON_WEEKS);
    expect(s.playoffs?.settled).toBe(true);
    expect(stops.has('alerts')).toBe(true);
    expect(stops.has('deadlineDue')).toBe(true);
  });

  it('pops up when the windows close and open', () => {
    const s = newGame(11);
    const titles: string[] = [];
    while (s.phase === 'season') {
      if (deadlineDayDue(s)) skipDeadlineDay(s);
      playWeek(s);
      titles.push(...(s.alerts ?? []).map((a) => a.title));
      clearAlerts(s);
      if (s.events?.pending) answerEvent(s, 0);
    }
    expect(titles.filter((t) => t === 'The transfer window has closed')).toHaveLength(2);
    expect(titles).toContain('The winter transfer window is open');
    // The summer window opens when the season ends (unless the continental cup freezes squads).
    if (windowOpen(s)) expect(titles).toContain('The summer transfer window is open');
  });

  it('asks about deadline day on the last week of each window, once', () => {
    const s = newGame(5);
    while (s.week < SUMMER_WINDOW_WEEKS - 1) {
      expect(deadlineDayDue(s)).toBe(false);
      playWeek(s);
    }
    expect(deadlineDayDue(s)).toBe(true);
    skipDeadlineDay(s);
    expect(deadlineDayDue(s)).toBe(false);
    expect(deadlineDayActive(s)).toBeNull();
    playWeek(s);
    expect(windowOpen(s)).toBe(false);
    while (s.week < winterStart(s) + 3) playWeek(s);
    expect(deadlineDayDue(s)).toBe(true);
  });

  it('runs twelve hourly turns with bids for listed players and falling prices elsewhere', () => {
    const s = newGame(9);
    while (s.week < SUMMER_WINDOW_WEEKS - 1) playWeek(s);
    clearAlerts(s);
    const mine = Object.values(s.players).filter((p) => p.clubId === s.playerClubId && !p.academy && !p.loan);
    for (const p of mine.slice(0, 4)) setListed(s, p.id, true);
    const other = Object.values(s.players).find((p) => p.clubId > 0 && p.clubId !== s.playerClubId && !p.loan)!;
    other.listed = true;
    const before = askingPrice(s, other);
    const bidsBefore = s.incomingBids.length;

    if (s.events?.pending) answerEvent(s, 0);
    s.resignRequest = false;
    startDeadlineDay(s);
    expect(simStop(s)?.kind).toBe('deadlineActive');
    for (let h = 0; h < DEADLINE_HOURS - 1; h++) playDeadlineHour(s);
    expect(deadlineDayActive(s)).not.toBeNull();
    expect(s.incomingBids.length).toBeGreaterThan(bidsBefore);
    expect(s.alerts?.some((a) => a.kind === 'bid')).toBe(true);
    // The last turn reaches the deadline: unanswered bids lapse and their pop-ups go with them.
    expect(playDeadlineHour(s)).toEqual([]);
    expect(s.deadline?.hour).toBe(DEADLINE_HOURS);
    expect(deadlineDayActive(s)).toBeNull();
    expect(s.incomingBids).toHaveLength(0);
    expect(s.alerts?.some((a) => a.kind === 'bid')).toBe(false);
    // Extra hours do nothing once it's over.
    expect(playDeadlineHour(s)).toEqual([]);

    // Prices fall while it runs, then go back to normal.
    const s2 = newGame(9);
    while (s2.week < SUMMER_WINDOW_WEEKS - 1) playWeek(s2);
    const o2 = s2.players[other.id];
    o2.listed = true;
    startDeadlineDay(s2);
    for (let h = 0; h < 6; h++) playDeadlineHour(s2);
    expect(askingPrice(s2, o2)).toBeLessThan(before);
    endDeadlineDay(s2);
    expect(askingPrice(s2, o2)).toBe(before);

    // The window then shuts as normal, and unanswered bids lapse.
    clearAlerts(s);
    playWeek(s);
    expect(windowOpen(s)).toBe(false);
    expect(s.incomingBids).toHaveLength(0);
    expect(s.alerts?.some((a) => a.kind === 'windowClosed')).toBe(true);
  });

  it('sends no bid news once the window has shut', () => {
    for (const seed of [2, 9, 13]) {
      const s = newGame(seed);
      while (!deadlineDayDue(s)) {
        playWeek(s);
        if (s.events?.pending) answerEvent(s, 0);
      }
      const mine = Object.values(s.players).filter((p) => p.clubId === s.playerClubId && !p.academy && !p.loan);
      for (const p of mine.slice(0, 6)) setListed(s, p.id, true);
      skipDeadlineDay(s);
      clearAlerts(s);
      playWeek(s);
      expect(windowOpen(s)).toBe(false);
      expect(s.incomingBids).toHaveLength(0);
      expect(s.alerts?.some((a) => a.kind === 'bid')).toBe(false);
    }
  });

  it('loads saves from before quick sim and deadline day', () => {
    const s = newGame(3);
    while (s.week < SUMMER_WINDOW_WEEKS - 1) playWeek(s);
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    delete old.alerts;
    delete old.deadline;
    const m = migrate(old);
    if (m.events?.pending) answerEvent(m, 0);
    m.resignRequest = false;
    expect(simStop(m)?.kind).toBe('deadlineDue');
    skipDeadlineDay(m);
    expect(simStop(m)).toBeNull();
    simWeek(m);
    expect(m.week).toBe(SUMMER_WINDOW_WEEKS);
  });
});
