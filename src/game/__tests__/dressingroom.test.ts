import { describe, expect, it } from 'vitest';
import { playerChemistry, teamChemistry, BONDS_LABEL, ATMOSPHERE_LABEL } from '../chemistry';
import { addBond, bondsOf, dressingRoomWeek, influenceOf, squadInfluences } from '../dressingRoom';
import { migrate, playWeek, squadOf, startSeason } from '../engine';
import { answerEvent, buildEvent, eventsOf } from '../events';
import { Rng } from '../rng';
import { playerValue } from '../transfers';
import { createWorld, PRESETS } from '../worldgen';
import type { GameState } from '../types';

function newGame(seed = 42): GameState {
  const state = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(state);
  return state;
}

const squad = (s: GameState) => squadOf(s, s.playerClubId);

describe('dressing room', () => {
  it('starts a new career with a friendship or two', () => {
    const s = newGame();
    const bonds = bondsOf(s);
    expect(bonds.length).toBeGreaterThanOrEqual(1);
    expect(bonds.every((b) => b.kind === 'friendship')).toBe(true);
    for (const b of bonds) {
      expect(s.players[b.a].clubId).toBe(s.playerClubId);
      expect(s.players[b.b].clubId).toBe(s.playerClubId);
      expect(b.reason).toBeTruthy();
    }
  });

  it('sorts players into positive, neutral and negative influences', () => {
    const s = newGame();
    const [a, b, c] = squad(s);
    a.personality = 'Leader';
    a.morale = 70;
    b.personality = 'Ego';
    b.morale = 30;
    c.personality = 'Mercenary';
    c.morale = 70;
    c.age = 25;
    expect(influenceOf(a).tone).toBe('positive');
    expect(influenceOf(b).tone).toBe('negative');
    expect(influenceOf(c).tone).toBe('neutral');
    c.transferRequest = 'refused';
    expect(influenceOf(c).tone).toBe('negative');
  });

  it('a bad atmosphere lowers everyone else’s chemistry', () => {
    const s = newGame();
    const sq = squad(s);
    const m = s.managers[s.clubs[s.playerClubId].managerId];
    for (const p of sq) {
      p.personality = 'Team player';
      p.morale = 70;
    }
    const good = teamChemistry(sq, sq, m);
    for (const p of sq.slice(0, 16)) {
      p.personality = 'Hothead';
      p.morale = 30;
    }
    const target = sq[sq.length - 1];
    const atm = playerChemistry(target, sq, m).factors.find((f) => f.label === ATMOSPHERE_LABEL)!;
    expect(atm.value).toBeLessThan(0);
    expect(teamChemistry(sq, sq, m)).toBeLessThan(good);
  });

  it('friends lift and feuds hurt chemistry, and only at the player club', () => {
    const s = newGame();
    s.dressingRoom = { bonds: [] };
    const sq = squad(s);
    const m = s.managers[s.clubs[s.playerClubId].managerId];
    const [a, b, c] = sq;
    const base = playerChemistry(a, sq, m, { bonds: bondsOf(s) }).value;
    expect(playerChemistry(a, sq, m).factors.some((f) => f.label === BONDS_LABEL)).toBe(false);
    addBond(s, 'friendship', a, b);
    const withFriend = playerChemistry(a, sq, m, { bonds: bondsOf(s) }).value;
    expect(withFriend).toBeGreaterThan(base);
    addBond(s, 'feud', a, c);
    const ctx = { bonds: bondsOf(s), influences: squadInfluences(sq, bondsOf(s)) };
    const withFeud = playerChemistry(a, sq, m, ctx);
    expect(withFeud.value).toBeLessThan(withFriend);
    expect(withFeud.factors.find((f) => f.label === BONDS_LABEL)!.value).toBeLessThan(0);
  });

  it('a friend leaving hurts, and the bond is dropped', () => {
    const s = newGame();
    s.dressingRoom = { bonds: [] };
    const [a, b] = squad(s);
    addBond(s, 'friendship', a, b);
    b.clubId = 0;
    const before = a.morale;
    dressingRoomWeek(s, new Rng(1));
    expect(bondsOf(s).some((x) => x.a === b.id || x.b === b.id)).toBe(false);
    expect(a.morale).toBeLessThan(before);
    expect(s.news[0].title).toContain(a.lastName);
  });

  it('feuds come up as events and the answer decides whether one starts', () => {
    const s = newGame();
    s.dressingRoom = { bonds: [] };
    const ev = buildEvent(s, new Rng(3), 'feud')!;
    expect(ev).not.toBeNull();
    eventsOf(s).pending = ev;
    answerEvent(s, 2); // let them sort it out
    expect(bondsOf(s).filter((b) => b.kind === 'feud')).toHaveLength(1);

    const t = newGame();
    t.dressingRoom = { bonds: [] };
    eventsOf(t).pending = buildEvent(t, new Rng(3), 'feud');
    answerEvent(t, 0); // mediator
    expect(bondsOf(t).some((b) => b.kind === 'feud')).toBe(false);
  });

  it('a transfer request lowers value; refusing it makes a negative influence until he cheers up', () => {
    const s = newGame();
    const p = squad(s)[0];
    p.morale = 15;
    const value = playerValue(p);
    eventsOf(s).pending = buildEvent(s, new Rng(1), 'transfer_request');
    expect(eventsOf(s).pending?.data.playerId).toBe(p.id);
    answerEvent(s, 2); // refuse
    expect(p.transferRequest).toBe('refused');
    expect(playerValue(p)).toBeLessThan(value);
    expect(influenceOf(p).tone).toBe('negative');
    p.morale = 80;
    dressingRoomWeek(s, new Rng(1));
    expect(p.transferRequest).toBeUndefined();
  });

  it('very unhappy players hand in transfer requests during a season', () => {
    const s = newGame(7);
    const p = squad(s)[3];
    let asked = false;
    for (let i = 0; i < 20 && !asked; i++) {
      p.morale = 10;
      playWeek(s);
      const ev = s.events?.pending;
      if (ev?.key === 'transfer_request') asked = true;
      else if (ev) answerEvent(s, 0);
    }
    expect(asked).toBe(true);
  });

  it('loads saves from before the dressing room and keeps them plain JSON', () => {
    const old = JSON.parse(JSON.stringify(newGame(5)));
    delete old.dressingRoom;
    const loaded = migrate(old);
    expect(loaded.dressingRoom?.bonds.length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 10; i++) {
      playWeek(loaded);
      if (loaded.events?.pending) answerEvent(loaded, 0);
    }
    expect(JSON.parse(JSON.stringify(loaded.dressingRoom))).toEqual(loaded.dressingRoom);
  });
});
