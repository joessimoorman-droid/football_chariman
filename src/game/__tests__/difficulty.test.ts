import { describe, expect, it } from 'vitest';
import { DIFFICULTY, SETUP } from '../config';
import { startSeason } from '../engine';
import { answerEvent, bigMoveChance, eventsOf, rejectIncomingBid } from '../events';
import { wageDemand, windowOpen } from '../transfers';
import { createWorld, fitToBudget, PRESETS, sliderTotal } from '../worldgen';
import type { Difficulty, GameState, SetupSliders } from '../types';

function newGame(difficulty: Difficulty, sliders: SetupSliders = PRESETS.Balanced, seed = 7): GameState {
  const s = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty, sliders,
  });
  startSeason(s);
  return s;
}

const LEVELS: Difficulty[] = ['Easy', 'Normal', 'Hard'];

describe('difficulty', () => {
  it('starts every difficulty with low facilities, even when maxing them out', () => {
    for (const d of LEVELS) {
      const sliders = fitToBudget(PRESETS['Youth Factory'], d);
      expect(sliderTotal(sliders)).toBe(SETUP.budget[d]);
      const g = newGame(d, sliders);
      const club = g.clubs[g.playerClubId];
      expect(club.trainingGround).toBe(DIFFICULTY[d].facilityMax);
      expect(club.academy).toBe(DIFFICULTY[d].facilityMax);
      expect(club.academy).toBeLessThanOrEqual(6);
    }
    const hard = newGame('Hard', fitToBudget(PRESETS.Balanced, 'Hard'));
    expect(hard.clubs[hard.playerClubId].trainingGround).toBe(1);
    expect(hard.clubs[hard.playerClubId].academy).toBe(1);
    const none = { cash: 5, squad: 5, stadium: 5, training: 0, academy: 0, fanbase: 5, sponsors: 5 };
    const normal = newGame('Normal', none);
    expect(normal.clubs[normal.playerClubId].trainingGround).toBe(2);
  });

  it('pays 20% more on Hard and 20% less on Easy', () => {
    const wages = (d: Difficulty) => {
      const s = newGame(d);
      const squad = Object.values(s.players).filter((p) => p.clubId === s.playerClubId).sort((a, b) => a.id - b.id);
      return { bill: squad.reduce((a, p) => a + p.wage, 0), ask: wageDemand(s, squad[0], true) };
    };
    const easy = wages('Easy');
    const normal = wages('Normal');
    const hard = wages('Hard');
    expect(hard.bill / normal.bill).toBeCloseTo(1.2, 1);
    expect(easy.bill / normal.bill).toBeCloseTo(0.8, 1);
    expect(hard.ask / normal.ask).toBeGreaterThan(1.1);
    expect(easy.ask / normal.ask).toBeLessThan(0.9);
  });

  it('makes players push for a big move more on Hard than on Easy', () => {
    const chance = (d: Difficulty) => {
      const s = newGame(d);
      const p = Object.values(s.players).find((x) => x.clubId === s.playerClubId)!;
      p.personality = 'Team player';
      const buyer = s.groups.find((g) => g.tier === 1)!.clubIds[0];
      return bigMoveChance(s, { id: 1, playerId: p.id, fromClub: buyer, fromName: 'Big Club', fee: 100_000, expiresWeek: 99 });
    };
    expect(chance('Hard')).toBeGreaterThan(chance('Normal'));
    expect(chance('Normal')).toBeGreaterThan(chance('Easy'));
  });

  it('a rejected big bid can come back 20% higher, and refusing again upsets the player', () => {
    for (const sell of [true, false]) {
      const s = newGame('Hard');
      expect(windowOpen(s)).toBe(true);
      const p = Object.values(s.players).find((x) => x.clubId === s.playerClubId && !x.academy)!;
      p.personality = 'Mercenary';
      p.morale = 70;
      const buyer = s.groups.find((g) => g.tier === 1)!.clubIds[0];
      let pushed = false;
      for (let i = 0; i < 20 && !pushed; i++) {
        const id = s.nextId++;
        s.incomingBids.push({ id, playerId: p.id, fromClub: buyer, fromName: s.clubs[buyer].name, fee: 100_000, expiresWeek: 99 });
        rejectIncomingBid(s, id);
        pushed = eventsOf(s).pending?.key === 'big_move';
      }
      expect(pushed).toBe(true);
      expect(eventsOf(s).pending!.data.fee).toBe(120_000);
      const balance = s.clubs[s.playerClubId].finances.balance;
      answerEvent(s, sell ? 0 : 1);
      if (sell) {
        expect(p.clubId).toBe(buyer);
        expect(s.clubs[s.playerClubId].finances.balance).toBe(balance + 120_000);
      } else {
        expect(p.clubId).toBe(s.playerClubId);
        expect(p.morale).toBe(70 - 28);
      }
    }
  });
});
