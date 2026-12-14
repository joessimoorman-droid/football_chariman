import { describe, expect, it } from 'vitest';
import { playMidweek, playWeek, startSeason } from '../engine';
import { bigStadiumOffer, cupMatchesFor, cupMatchThisWeek } from '../cups';
import { answerEvent, eventsOf, eventsWeek } from '../events';
import { Rng } from '../rng';
import { createWorld, PRESETS } from '../worldgen';
import type { CupTie, GameState } from '../types';

function newGame(seed = 42): GameState {
  const state = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(state);
  return state;
}

/** Make the player's first-round tie a home tie against a big club, played next week or later. */
function bigHomeTie(state: GameState): CupTie {
  const cup = state.cup!;
  const me = state.playerClubId;
  const round = cup.rounds[cup.rounds.length - 1];
  let tie = round.ties.find((t) => t.home === me || t.away === me);
  if (!tie) {
    // Not drawn (a bye, or the club comes in later): put it in the first tie.
    tie = round.ties[0];
    round.byes = round.byes.filter((b) => b !== me);
  }
  if (tie.away === me) tie.away = tie.home;
  tie.home = me;
  tie.neutral = undefined;
  const opp = state.clubs[tie.away];
  opp.fanbase = state.clubs[me].stadiumCapacity * 5;
  state.week = Math.max(1, round.weeks[0] - 1);
  eventsOf(state).pending = null;
  return tie;
}

describe('moving a cup tie to the bigger ground', () => {
  it('offers the move only when the opponent has more fans than our seats', () => {
    const s = newGame();
    const tie = bigHomeTie(s);
    expect(bigStadiumOffer(s)?.tie.id).toBe(tie.id);
    s.clubs[tie.away].fanbase = s.clubs[s.playerClubId].stadiumCapacity - 1;
    expect(bigStadiumOffer(s)).toBeUndefined();
  });

  it('raises a decision event once; declining keeps the home tie', () => {
    const s = newGame();
    const tie = bigHomeTie(s);
    eventsWeek(s, new Rng(1));
    expect(eventsOf(s).pending?.key).toBe('cup_big_stadium');
    answerEvent(s, 1);
    expect(tie.home).toBe(s.playerClubId);
    expect(tie.gateShare).toBeUndefined();
    eventsWeek(s, new Rng(2));
    expect(eventsOf(s).pending?.key).not.toBe('cup_big_stadium');
  });

  it('accepting plays away and pays half the gate as a lump sum', () => {
    const s = newGame();
    const tie = bigHomeTie(s);
    const me = s.playerClubId;
    const opp = tie.away;
    eventsWeek(s, new Rng(1));
    answerEvent(s, 0);
    expect(tie.home).toBe(opp);
    expect(tie.away).toBe(me);
    expect(tie.gateShare).toBe(me);
    const m = cupMatchesFor(s).find((x) => !x.played)!;
    expect(m.home).toBe(opp);
    expect(m.note).toMatch(/50\/50/);

    s.week = s.cup!.rounds.at(-1)!.weeks[0];
    eventsOf(s).pending = null;
    expect(cupMatchThisWeek(s)).toBeDefined();
    const club = s.clubs[me];
    const before = club.finances.season['Cup gate share'] ?? 0;
    const tickets = club.finances.season['Matchday tickets'] ?? 0;
    playMidweek(s);
    const share = (club.finances.season['Cup gate share'] ?? 0) - before;
    expect(share).toBeGreaterThan(0);
    expect(club.finances.season['Matchday tickets'] ?? 0).toBe(tickets);
    expect(s.news.some((n) => n.title === 'Cup gate share paid')).toBe(true);
    playWeek(s);
  });
});
