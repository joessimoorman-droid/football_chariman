import { describe, expect, it } from 'vitest';
import { migrate, playWeek, startSeason } from '../engine';
import { answerEvent, buildEvent, CHOICE_EVENT_KEYS, effectMultiplier, eventsOf, NEWS_EVENT_KEYS } from '../events';
import { Rng } from '../rng';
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

describe('club events', () => {
  it('has a good spread of choice and news events', () => {
    expect(CHOICE_EVENT_KEYS.length).toBeGreaterThanOrEqual(15);
    expect(NEWS_EVENT_KEYS.length).toBeGreaterThanOrEqual(8);
  });

  it('fires choice events through a season and answering them always works', () => {
    const s = newGame(3);
    const seen = new Set<string>();
    let news = 0;
    while (s.phase === 'season') {
      const before = s.news.length;
      playWeek(s);
      news += s.news.length - before;
      const p = s.events?.pending;
      if (p) {
        seen.add(p.key);
        expect(p.choices.length).toBeGreaterThanOrEqual(2);
        // Plain JSON: a save must survive a round trip.
        expect(JSON.parse(JSON.stringify(p))).toEqual(p);
        const r = answerEvent(s, s.week % p.choices.length);
        expect(r?.text).toBeTruthy();
        expect(s.events?.pending).toBeNull();
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
    expect(news).toBeGreaterThan(0);
  });

  it('can build and answer every choice event with every answer', () => {
    for (const key of CHOICE_EVENT_KEYS) {
      for (let i = 0; i < 3; i++) {
        const s = newGame(11);
        // Make the conditional events possible.
        s.clubs[s.playerClubId].finances.ticketPrice = 200;
        s.sponsors = s.sponsorOffers.slice(0, 1);
        for (const p of Object.values(s.players)) if (p.clubId === s.playerClubId) p.nationality = 'ESP';
        // A very unhappy player, for a transfer request.
        const sad = Object.values(s.players).find((p) => p.clubId === s.playerClubId && !p.academy);
        if (sad) sad.morale = 20;
        const ev = buildEvent(s, new Rng(5), key);
        expect(ev, key).not.toBeNull();
        if (!ev || i >= ev.choices.length) continue;
        eventsOf(s).pending = ev;
        const balance = s.clubs[s.playerClubId].finances.balance;
        const r = answerEvent(s, i);
        expect(r, `${key} #${i}`).not.toBeNull();
        if (ev.choices[i].cost) expect(s.clubs[s.playerClubId].finances.balance).toBeLessThan(balance);
        expect(s.boardTrust).toBeGreaterThanOrEqual(0);
        expect(s.clubs[s.playerClubId].fanMood).toBeLessThanOrEqual(100);
      }
    }
  });

  it('effects wear off', () => {
    const s = newGame();
    eventsOf(s).effects.push({ kind: 'merch', mult: 1.2, weeksLeft: 2, label: 'Test' });
    expect(effectMultiplier(s, 'merch')).toBeCloseTo(1.2);
    expect(effectMultiplier(s, 'demand')).toBe(1);
    playWeek(s);
    playWeek(s);
    expect(s.events!.effects.some((e) => e.label === 'Test')).toBe(false);
  });

  it('loads saves from before events existed', () => {
    const old = JSON.parse(JSON.stringify(newGame()));
    delete old.events;
    const loaded = migrate(old);
    expect(loaded.events).toEqual({ pending: null, lastSeen: {}, lastChoiceAt: -99, effects: [] });
    for (let i = 0; i < 6; i++) playWeek(loaded);
  });
});
