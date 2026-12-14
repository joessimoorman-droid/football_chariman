import { describe, expect, it } from 'vitest';
import { careerReport, careerRecord } from '../career';
import { beginNextSeason, clubNames, formatMoney, formatWage, migrate, playerClub, playerGroup, playWeek, resign, startSeason } from '../engine';
import { computeTable } from '../league';
import type { GameState } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(seed = 11) {
  const s = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

function playSeason(s: GameState) {
  while (s.phase === 'season') playWeek(s);
}

function report(s: GameState) {
  const g = playerGroup(s);
  const pos = computeTable(g, clubNames(s)).findIndex((r) => r.clubId === s.playerClubId) + 1;
  return careerReport(s, g.tier, g.name, pos);
}

describe('money and wage display', () => {
  it('shows short or full amounts', () => {
    const s = newGame();
    s.settings.currency = '£';
    expect(formatMoney(s, 1_250_000)).toBe('£1.25m');
    s.settings.moneyStyle = 'full';
    expect(formatMoney(s, 1_250_000)).toBe('£1,250,000');
    expect(formatMoney(s, -4_500)).toBe('-£4,500');
  });

  it('shows wages in the chosen period', () => {
    const s = newGame();
    s.settings.currency = '€';
    expect(formatWage(s, 1000)).toBe('€1k/wk');
    s.settings.wagePeriod = 'year';
    expect(formatWage(s, 1000)).toBe('€52k/yr');
    s.settings.wagePeriod = 'month';
    expect(formatWage(s, 1200)).toBe('€5.2k/mo');
  });
});

describe('career record', () => {
  it('starts with the club on day one', () => {
    const s = newGame();
    const r = careerRecord(s);
    expect(r.start?.tier).toBe(5);
    expect(r.start?.fanbase).toBe(playerClub(s).fanbase);
  });

  it('keeps seasons, legends and records across two seasons', () => {
    const s = newGame();
    playSeason(s);
    const mid = report(s);
    expect(mid.table).toHaveLength(1);
    expect(mid.table[0].live).toBe(false);
    expect(mid.appearances.length).toBeGreaterThan(0);
    expect(careerRecord(s).seasons[0].season).toBe(2026);
    beginNextSeason(s);
    // Last season's appearances are now in the stored totals.
    const totals = Object.values(careerRecord(s).players);
    expect(totals.reduce((a, t) => a + t.apps, 0)).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) playWeek(s);
    const r = report(s);
    expect(r.table).toHaveLength(2);
    expect(r.table[1].live).toBe(true);
    expect(r.recordCrowd).toBeTruthy();
    // A legend's appearances are last season's plus this season's so far.
    const top = r.appearances[0];
    expect(top.apps).toBeGreaterThan(0);
    expect(r.seasons).toBe(1);
  });

  it('builds a summary for saves from before records existed', () => {
    const s = newGame();
    playSeason(s);
    beginNextSeason(s);
    delete s.record;
    const loaded = migrate(JSON.parse(JSON.stringify(s)) as GameState);
    const r = report(loaded);
    expect(r.table).toHaveLength(2);
    expect(r.table[0].cups).toEqual([]);
    expect(r.startTier).toBe(5);
    expect(r.growth.find((x) => x.label === 'Fans')?.from).toBeUndefined();
    // Still works after the career ends.
    resign(loaded);
    expect(report(loaded).seasons).toBeGreaterThanOrEqual(1);
  });
});
