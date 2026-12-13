import { describe, expect, it } from 'vitest';
import { playWeek, startSeason } from '../engine';
import { Rng } from '../rng';
import { acceptBid, generateBids, ownListed, playerValue, refreshTransferList, setListed, transferListed } from '../transfers';
import type { GameState } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(seed = 33): GameState {
  const s = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

const mine = (s: GameState) => Object.values(s.players).filter((p) => p.clubId === s.playerClubId && !p.academy);

describe('listing your own players', () => {
  it('lists and unlists a player, and keeps him off the market you buy from', () => {
    const s = newGame();
    const p = mine(s)[0];
    expect(setListed(s, p.id, true)).toBeNull();
    expect(ownListed(s).map((x) => x.id)).toEqual([p.id]);
    expect(transferListed(s).some((x) => x.id === p.id)).toBe(false);
    refreshTransferList(s, new Rng(1), true);
    expect(p.listed).toBe(true);
    setListed(s, p.id, false);
    expect(ownListed(s)).toHaveLength(0);
  });

  it('refuses players at other clubs', () => {
    const s = newGame();
    const other = Object.values(s.players).find((p) => p.clubId > 0 && p.clubId !== s.playerClubId)!;
    expect(setListed(s, other.id, true)).toMatch(/Only/);
  });

  it('draws more bids, below full value, for listed players', () => {
    let listedBids = 0;
    let otherBids = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame(seed);
      const squad = mine(s).sort((a, b) => a.rating - b.rating);
      const listed = squad.slice(0, 3);
      for (const p of listed) setListed(s, p.id, true);
      const rng = new Rng(seed);
      for (let w = 0; w < 4; w++) {
        s.week = w;
        generateBids(s, rng);
      }
      for (const b of s.incomingBids) {
        const p = s.players[b.playerId];
        if (p.listed) {
          listedBids++;
          expect(b.fee).toBeLessThanOrEqual(playerValue(p) * 0.95);
        } else otherBids++;
      }
    }
    expect(listedBids).toBeGreaterThan(otherBids);
  });

  it('takes a sold player off the list and old saves without the flag still work', () => {
    const s = newGame();
    const p = mine(s)[0];
    setListed(s, p.id, true);
    s.incomingBids.push({ id: 9999, playerId: p.id, fromClub: s.groups[0].clubIds[0], fromName: 'Buyer', fee: 10_000, expiresWeek: 5 });
    expect(acceptBid(s, 9999)).toBeNull();
    expect(p.listed).toBe(false);
    expect(ownListed(s)).toHaveLength(0);
    for (const x of mine(s)) delete x.listed;
    expect(() => playWeek(s)).not.toThrow();
  });
});
