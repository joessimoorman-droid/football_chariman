import { describe, expect, it } from 'vitest';
import { beginNextSeason, playWeek, squadOf, startSeason } from '../engine';
import { Rng } from '../rng';
import { band, visiblePlayers } from '../scouting';
import { fireStaff, hireStaff } from '../staff';
import {
  acceptBid, askingPrice, counterBid, managerWishlist, offerContract, offerFee, signPlayer, startContractTalk, startFeeTalk, windowOpen,
} from '../transfers';
import { createWorld, PRESETS } from '../worldgen';

function newGame(seed = 3) {
  const s = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

describe('staff', () => {
  it('starts with a scout watching home and a physio, and can hire and fire', () => {
    const s = newGame();
    expect(s.staff.map((x) => x.role).sort()).toEqual(['Physio', 'Scout']);
    expect(s.scouting.assignments[0].region).toBe('ENG');
    const coach = s.staffMarket.find((x) => x.role === 'ATT coach')!;
    expect(hireStaff(s, coach.id)).toBeNull();
    expect(s.staff.some((x) => x.id === coach.id)).toBe(true);
    const other = s.staffMarket.find((x) => x.role === 'ATT coach')!;
    expect(hireStaff(s, other.id)).toMatch(/already/);
    expect(fireStaff(s, coach.id)).toBe(coach.wage * 8);
  });
});

describe('scouting', () => {
  it('scouts report players, and bands narrow with watching', () => {
    const s = newGame();
    for (let i = 0; i < 4; i++) playWeek(s);
    const known = Object.keys(s.scouting.known);
    expect(known.length).toBeGreaterThan(0);
    const p = s.players[Number(known[0])];
    const before = band(s, p);
    expect(before.lo).toBeLessThanOrEqual(Math.round(p.rating) + 1);
    expect(before.hi).toBeGreaterThanOrEqual(Math.round(p.rating) - 1);
    s.scouting.shortlist.push(p.id);
    for (let i = 0; i < 4; i++) playWeek(s);
    const after = band(s, s.players[p.id]);
    expect(after.hi - after.lo).toBeLessThan(before.hi - before.lo);
    expect(visiblePlayers(s).some((x) => x.id === p.id)).toBe(true);
  });
});

describe('transfers', () => {
  it('negotiates a fee and a contract, then signs the player', () => {
    const s = newGame();
    const rng = new Rng(1);
    const target = Object.values(s.players).find((p) => p.clubId > 0 && p.clubId !== s.playerClubId && p.rating < 48 && p.rating > 40)!;
    let fee = startFeeTalk(s, target);
    fee = offerFee(s, fee, Math.round(fee.asking * 0.4), 0);
    expect(fee.status).toBe('open');
    fee = offerFee(s, fee, fee.asking, 0);
    expect(fee.status).toBe('agreed');
    let c = startContractTalk(s, target);
    c = offerContract(s, c, { wage: c.demandWage, signingFee: c.demandSigning, years: c.years });
    expect(c.status).toBe('agreed');
    const before = squadOf(s, s.playerClubId).length;
    const balance = s.clubs[s.playerClubId].finances.balance;
    expect(windowOpen(s)).toBe(true);
    expect(signPlayer(s, rng, target.id, fee.agreedFee!, 0, { wage: c.demandWage, signingFee: c.demandSigning, years: c.years })).toBeNull();
    expect(squadOf(s, s.playerClubId).length).toBe(before + 1);
    expect(s.clubs[s.playerClubId].finances.balance).toBe(balance - fee.agreedFee! - c.demandSigning);
  });

  it('collapses after three failed rounds', () => {
    const s = newGame();
    const target = Object.values(s.players).find((p) => p.clubId > 0 && p.clubId !== s.playerClubId)!;
    let fee = startFeeTalk(s, target);
    for (let i = 0; i < 3; i++) fee = offerFee(s, fee, Math.round(fee.asking * 0.7), 0);
    expect(fee.status).toBe('collapsed');
  });

  it('agents walk away from lowball offers', () => {
    const s = newGame();
    const target = Object.values(s.players).find((p) => p.clubId === 0 && !p.abroadClub)!;
    expect(askingPrice(s, target)).toBe(0);
    const c = offerContract(s, startContractTalk(s, target), { wage: 10, signingFee: 0, years: 2 });
    expect(c.status).toBe('walked');
  });

  it('sells a player when you accept a bid', () => {
    const s = newGame();
    const p = squadOf(s, s.playerClubId)[0];
    s.incomingBids.push({ id: 999, playerId: p.id, fromClub: s.groups[0].clubIds[0], fromName: 'Buyer', fee: 50_000, expiresWeek: 5 });
    expect(counterBid(s, 999, 55_000)).toMatch(/agree/);
    const balance = s.clubs[s.playerClubId].finances.balance;
    expect(acceptBid(s, 999)).toBeNull();
    expect(s.players[p.id].clubId).toBe(s.groups[0].clubIds[0]);
    expect(s.clubs[s.playerClubId].finances.balance).toBe(balance + 55_000);
  });

  it('runs two seasons with bids, contracts and wishlists without breaking', () => {
    const s = newGame(9);
    for (let season = 0; season < 2; season++) {
      while (s.phase === 'season') {
        playWeek(s);
        expect(managerWishlist(s).length).toBeLessThanOrEqual(3);
      }
      beginNextSeason(s);
    }
    expect(squadOf(s, s.playerClubId).length).toBeGreaterThanOrEqual(15);
  });
});
