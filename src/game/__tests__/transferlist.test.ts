import { describe, expect, it } from 'vitest';
import { NATION_IDS } from '../nations';
import { beginNextSeason, playWeek, startSeason } from '../engine';
import { band, toggleShortlist } from '../scouting';
import { hireStaff } from '../staff';
import { askingPrice, freeAgents, playerValue, transferListed } from '../transfers';
import type { GameState } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(seed = 21): GameState {
  const s = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

describe('transfer list and free agents', () => {
  it('starts with listed players at home and abroad, and free agents in every region', () => {
    const s = newGame();
    const listed = transferListed(s);
    expect(listed.length).toBeGreaterThan(50);
    expect(listed.some((p) => p.clubId > 0)).toBe(true);
    expect(listed.some((p) => p.abroadClub)).toBe(true);
    expect(listed.every((p) => p.clubId !== s.playerClubId)).toBe(true);
    const regions = new Set(freeAgents(s).map((p) => p.region));
    expect(regions.size).toBe(NATION_IDS.length + 1);
    expect(freeAgents(s).every((p) => askingPrice(s, p) === 0)).toBe(true);
  });

  it('asks less for a listed player than for the same player unlisted', () => {
    const s = newGame();
    const p = transferListed(s).find((x) => x.clubId > 0 && !x.releaseClause)!;
    const listedAsk = askingPrice(s, p);
    p.listed = false;
    expect(askingPrice(s, p)).toBeGreaterThan(listedAsk);
    expect(listedAsk).toBeLessThan(playerValue(p));
  });

  it('narrows the band of a shortlisted listed player even without a scout in that region', () => {
    const s = newGame();
    const p = transferListed(s).find((x) => x.abroadClub && x.region !== 'ENG')!;
    expect(toggleShortlist(s, p.id)).toBe(true);
    const before = band(s, p);
    for (let i = 0; i < 6; i++) playWeek(s);
    const after = band(s, p);
    expect(after.hi - after.lo).toBeLessThan(before.hi - before.lo);
    expect(toggleShortlist(s, p.id)).toBe(false);
  });

  it('keeps the list moving and lets old free agents drop out between seasons', () => {
    const s = newGame();
    const scout = s.staffMarket.find((x) => x.role === 'Scout');
    if (scout) hireStaff(s, scout.id);
    const firstFree = new Set(freeAgents(s).map((p) => p.id));
    const firstListed = new Set(transferListed(s).map((p) => p.id));
    while (s.phase === 'season') playWeek(s);
    beginNextSeason(s);
    const nowFree = freeAgents(s);
    expect(nowFree.length).toBeGreaterThan(20);
    // Nobody left unsigned all season is still around. (One an AI club signed and let go again is a new free agent.)
    const signedSince = new Set(s.leagueTransfers.map((t) => t.playerId));
    expect(nowFree.filter((p) => firstFree.has(p.id) && !signedSince.has(p.id)).length).toBe(0);
    const nowListed = transferListed(s);
    expect(nowListed.filter((p) => !firstListed.has(p.id)).length).toBeGreaterThan(10);
  });
});
