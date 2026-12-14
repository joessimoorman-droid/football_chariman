import { describe, expect, it } from 'vitest';
import { clearAlerts } from '../alerts';
import { weeklyBudget } from '../budget';
import { skipDeadlineDay } from '../deadline';
import { answerEvent } from '../events';
import { beginNextSeason, playerClub, refuseResignation, regularWeeklyMoney, startSeason } from '../engine';
import { closeWeek, foldSummerIntoLastSeason } from '../finance';
import { OFFSEASON_WEEKS } from '../offseason';
import { simStop, simWeek } from '../quicksim';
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

function playSeason(s: GameState): void {
  for (let i = 0; i < 500 && s.phase === 'season'; i++) {
    const stop = simStop(s);
    if (stop?.kind === 'decision') answerEvent(s, 0);
    else if (stop?.kind === 'board') refuseResignation(s);
    else if (stop?.kind === 'alerts') clearAlerts(s);
    else if (stop?.kind === 'deadlineDue') skipDeadlineDay(s);
    else simWeek(s);
  }
}

const sum = (d: Record<string, number>) => Object.values(d).reduce((a, b) => a + b, 0);

describe('finances by category', () => {
  it('files every week, and the weeks add up to the season, summer included', () => {
    const s = newGame(3);
    playSeason(s);
    const club = playerClub(s);
    const season = s.season;
    // Summer spending after the season has ended still counts for it.
    club.finances.balance -= 1000;
    club.finances.season['Transfer fees'] = (club.finances.season['Transfer fees'] ?? 0) - 1000;
    club.finances.lastWeek['Transfer fees'] = (club.finances.lastWeek['Transfer fees'] ?? 0) - 1000;
    beginNextSeason(s);

    const h = club.finances.history.find((x) => x.season === season)!;
    expect(h.byKey).toBeDefined();
    expect(h.byKey!['Transfer fees']).toBeLessThanOrEqual(-1000);
    expect(h.income + h.spend).toBe(sum(h.byKey!));

    const weeks = (club.finances.weeks ?? []).filter((w) => w.season === season);
    // Off-season weeks move no regular money, so only weeks with money in them are filed.
    expect(weeks.length).toBeGreaterThanOrEqual(s.seasonWeeks);
    expect(weeks.length).toBeLessThanOrEqual(s.seasonWeeks + OFFSEASON_WEEKS);
    expect(new Set(weeks.map((w) => w.week)).size).toBe(weeks.length);
    const byKey: Record<string, number> = {};
    for (const w of weeks) for (const [k, v] of Object.entries(w.data)) byKey[k] = (byKey[k] ?? 0) + v;
    for (const [k, v] of Object.entries(h.byKey!)) expect(byKey[k] ?? 0).toBe(v);
    // Season tickets land in week 1.
    expect(weeks.find((w) => w.week === 1)!.data['Season tickets']).toBeGreaterThan(0);
  }, 60_000);

  it('keeps only this season and the last week by week', () => {
    const s = newGame(5);
    const club = playerClub(s);
    for (let season = 2026; season < 2030; season++) {
      club.finances.lastWeek = { 'Player wages': -10 };
      closeWeek(club, season, 3);
    }
    expect(new Set(club.finances.weeks!.map((w) => w.season))).toEqual(new Set([2028, 2029]));
  });

  it('loads old saves with no category history', () => {
    const s = newGame(9);
    const club = playerClub(s);
    delete club.finances.weeks;
    club.finances.history = [{ season: s.season - 1, income: 100, spend: -50, balance: 10 }];
    club.finances.season = { 'Player wages': -5 };
    foldSummerIntoLastSeason(club, s.season - 1);
    expect(club.finances.history[0]).toEqual({ season: s.season - 1, income: 100, spend: -50, balance: 10 });
    simWeek(s);
    simWeek(s);
    expect(club.finances.weeks!.length).toBe(1);
    expect(weeklyBudget(s).costs.length).toBeGreaterThan(0);
  });

  it('budget uses exactly what the week pays', () => {
    const s = newGame(11);
    const b = weeklyBudget(s);
    const regular = regularWeeklyMoney(s);
    expect(b.costs.find((c) => c.key === 'Player wages')!.perWeek).toBe(-regular['Player wages']);
    expect(b.income.every((l) => l.perWeek > 0)).toBe(true);
    expect(b.net).toBe(b.incomeTotal - b.costTotal);
    expect(b.emptySponsorSlots).toBe(5);
    // No home match yet: matchday money is an estimate.
    expect(b.income.find((l) => l.key === 'Matchday tickets')?.estimate).toBe(true);
  });

  it('flags a backroom that costs more than the club earns', () => {
    const s = newGame(13);
    s.staff = Array.from({ length: 10 }, (_, i) => ({ id: 90_000 + i, name: 'X', role: 'Scout' as const, stars: 2, wage: 2_000, age: 40 }));
    const staff = weeklyBudget(s).costs.find((c) => c.key === 'Staff wages')!;
    expect(staff.health).toBe('over');
    expect(weeklyBudget(s).health).toBe('over');
  });
});
