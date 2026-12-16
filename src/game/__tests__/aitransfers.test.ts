import { describe, expect, it } from 'vitest';
import { beginNextSeason, endSeason, playWeek, startSeason } from '../engine';
import { careerRows } from '../playerHistory';
import { Rng } from '../rng';
import { generateBids, movedThisSeason, setListed, signPlayer, transferSeason } from '../transfers';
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

function finishSeason(s: GameState) {
  while (s.phase === 'season') playWeek(s);
  if (s.phase === 'seasonEnd' && !s.lastSeasonSummary) endSeason(s);
  beginNextSeason(s);
}

describe('transfers between AI clubs', () => {
  it('AI clubs buy from each other and sign free agents, in season and in the summer', () => {
    const s = newGame();
    const first = s.season;
    finishSeason(s);
    const inSeason = s.leagueTransfers.filter((t) => t.season === first);
    const summer = s.leagueTransfers.filter((t) => t.season === first + 1 && t.week === 0);
    expect(inSeason.length).toBeGreaterThan(10);
    expect(summer.length).toBeGreaterThan(10);
    expect(s.leagueTransfers.some((t) => t.fromId > 0 && t.fee > 0)).toBe(true);
    expect(s.leagueTransfers.some((t) => t.fromId === 0 && t.fee === 0)).toBe(true);
    // The chairman's club is never part of it.
    expect(s.leagueTransfers.every((t) => t.fromId !== s.playerClubId && t.toId !== s.playerClubId)).toBe(true);
    // Nobody moves twice in one season.
    const seen = new Set<string>();
    for (const t of s.leagueTransfers) {
      const key = `${t.season}:${t.playerId}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('AI clubs only create youngsters from their academy; everyone else arrives by transfer', () => {
    const s = newGame();
    const before = new Set(Object.keys(s.players).map(Number));
    finishSeason(s);
    finishSeason(s);
    for (const g of s.groups) {
      for (const id of g.clubIds) {
        if (s.clubs[id].isPlayer) continue;
        const squad = Object.values(s.players).filter((p) => p.clubId === id && !p.academy);
        expect(squad.length).toBeGreaterThanOrEqual(18);
        for (const p of squad) {
          if (before.has(p.id) || s.leagueTransfers.some((t) => t.playerId === p.id)) continue;
          // Created during these two seasons: an academy youngster (17 or 18 on arrival, so 20 at most now).
          expect(p.age).toBeLessThanOrEqual(20);
        }
      }
    }
  });

  it('a move shows in the player history as a second club', () => {
    const s = newGame();
    const first = s.season;
    finishSeason(s);
    finishSeason(s);
    const moved = s.leagueTransfers.filter((t) => t.season === first + 1 && t.week > 0 && t.fromId > 0).map((t) => s.players[t.playerId]).filter(Boolean);
    expect(moved.length).toBeGreaterThan(0);
    const withTwoClubs = moved.filter((p) => new Set(careerRows(s, p).map((r) => r.c)).size >= 2);
    expect(withTwoClubs.length).toBeGreaterThan(0);
  });

  it('players who moved this season cannot be bought, listed or bid for', () => {
    const s = newGame();
    finishSeason(s);
    // A player an AI club just signed.
    const t = s.leagueTransfers.find((x) => x.season === s.season && s.players[x.playerId]?.clubId === x.toId)!;
    const p = s.players[t.playerId];
    expect(movedThisSeason(s, p)).toBe(true);
    expect(signPlayer(s, new Rng(1), p.id, 0, 0, { wage: p.wage * 2, years: 3, signingFee: 0 })).toMatch(/can't move again/);
    expect(p.clubId).toBe(t.toId);

    // One of the chairman's own players, marked as signed this season.
    const own = Object.values(s.players).find((x) => x.clubId === s.playerClubId && !x.academy && !x.loan)!;
    own.movedSeason = transferSeason(s);
    expect(setListed(s, own.id, true)).toMatch(/can't move again/);
    own.rating = 99;
    s.incomingBids = [];
    const rng = new Rng(5);
    for (let i = 0; i < 50; i++) generateBids(s, rng);
    expect(s.incomingBids.some((b) => b.playerId === own.id)).toBe(false);
  });
});
