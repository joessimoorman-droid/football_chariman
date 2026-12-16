import { describe, expect, it } from 'vitest';
import { beginNextSeason, endSeason, finishOffseason, playWeek, squadOf, startSeason } from '../engine';
import { careerRows, careerTotals } from '../playerHistory';
import type { GameState } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(seed = 7) {
  const s = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

function finishSeason(s: GameState) {
  while (s.phase === 'season') playWeek(s);
  if (s.phase === 'seasonEnd' && !s.lastSeasonSummary) endSeason(s);
  beginNextSeason(s);
}

describe('player history', () => {
  it('writes one row per player at the end of a season, matching the season stats', () => {
    const s = newGame();
    const season = s.season;
    while (s.phase === 'season') playWeek(s);
    // Playoff and continental matches in the off-season count for the season just played.
    finishOffseason(s);
    const before = new Map(Object.values(s.players).map((p) => [p.id, { apps: p.seasonApps, goals: p.seasonGoals, club: p.clubId, loan: !!p.loan || !!p.academy }]));
    beginNextSeason(s);
    let checked = 0;
    for (const p of Object.values(s.players)) {
      const b = before.get(p.id);
      if (!b || b.club === 0 || b.loan) continue;
      const rows = (p.seasons ?? []).filter((r) => r.s === season);
      // Players who moved between AI clubs during the season have a row per club.
      if (s.leagueTransfers.some((t) => t.playerId === p.id && t.season === season)) {
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.reduce((n, r) => n + r.a, 0)).toBe(b.apps);
        expect(rows[rows.length - 1].c).toBe(b.club);
        continue;
      }
      expect(rows).toHaveLength(1);
      expect(rows[0].c).toBe(b.club);
      expect(rows[0].a).toBe(b.apps);
      expect(rows[0].g).toBe(b.goals);
      expect(rows[0].t).toBeGreaterThan(0);
      if (rows[0].a) expect(rows[0].r).toBeGreaterThan(0);
      checked++;
    }
    expect(checked).toBeGreaterThan(1000);
    // Stats reset, and the new season shows as the current row.
    const p = squadOf(s, s.playerClubId)[0];
    const rows = careerRows(s, p);
    expect(rows.at(-1)!.current).toBe(true);
    expect(rows.at(-1)!.s).toBe(s.season);
  });

  it('splits a season between clubs when a player moves mid-season', () => {
    const s = newGame(11);
    for (let i = 0; i < 12; i++) playWeek(s);
    const p = squadOf(s, s.playerClubId).sort((a, b) => b.seasonApps - a.seasonApps)[0];
    const appsBefore = p.seasonApps;
    expect(appsBefore).toBeGreaterThan(0);
    const other = s.groups.find((g) => g.clubIds.includes(s.playerClubId))!.clubIds.find((id) => id !== s.playerClubId)!;
    p.clubId = other;
    // Before he plays for the new club, the history still shows him moving.
    const mid = careerRows(s, p);
    expect(mid.map((r) => r.c)).toEqual([s.playerClubId, other]);
    expect(mid[0].a).toBe(appsBefore);
    const season = s.season;
    finishSeason(s);
    const rows = (s.players[p.id]?.seasons ?? []).filter((r) => r.s === season);
    if (!s.players[p.id]) return; // retired
    expect(rows.map((r) => r.c)).toEqual([s.playerClubId, other]);
    expect(rows[0].a).toBe(appsBefore);
    expect(careerTotals(rows).apps).toBe(rows[0].a + rows[1].a);
  });

  it('starts recording mid-season for saves from before history existed', () => {
    const s = newGame(3);
    for (let i = 0; i < 10; i++) playWeek(s);
    for (const p of Object.values(s.players)) {
      delete p.seasons;
      delete p.stint;
    }
    const p = squadOf(s, s.playerClubId).sort((a, b) => b.seasonApps - a.seasonApps)[0];
    const rows = careerRows(s, p);
    expect(rows).toHaveLength(1);
    expect(rows[0].a).toBe(p.seasonApps);
    const season = s.season;
    const appsSoFar = p.seasonApps;
    while (s.phase === 'season') playWeek(s);
    const appsAtEnd = p.seasonApps;
    beginNextSeason(s);
    if (!s.players[p.id]) return; // retired
    const done = s.players[p.id].seasons!.filter((r) => r.s === season);
    expect(done.length).toBeGreaterThanOrEqual(1);
    expect(done[0].a).toBeGreaterThanOrEqual(appsSoFar);
    expect(careerTotals(done).apps).toBe(appsAtEnd);
  });
});
