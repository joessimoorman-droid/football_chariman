import { describe, expect, it } from 'vitest';
import {
  beginNextSeason, finishOffseason, migrate, offseasonMatchesLeft, offseasonMatchNow, playerClub, playOffseasonMatch, playOffseasonWeek, playWeek, startSeason,
} from '../engine';
import { NATION_IDS, NATIONS, promotedCount } from '../nations';
import { OFFSEASON_WEEKS, offseasonOver, offWeek } from '../offseason';
import { inPlayoffs, playoffMatchesFor } from '../playoffs';
import { windowOpen } from '../transfers';
import type { GameState, NationId } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(nation: NationId = 'ENG', seed = 42): GameState {
  const state = createWorld({
    seed, slot: 1, nation, clubName: 'Test Town FC', town: 'Test Town',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam Test', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(state);
  return state;
}

function playLeague(state: GameState): void {
  while (state.phase === 'season') playWeek(state);
}

/** Fix the player's league so it finishes in this order: the better-placed club wins every meeting 1-0. */
function rigLeague(state: GameState, place: number): void {
  while (state.week < state.seasonWeeks - 1) playWeek(state);
  const g = state.groups.find((x) => x.clubIds.includes(state.playerClubId))!;
  const others = g.clubIds.filter((id) => id !== state.playerClubId);
  const order = [...others.slice(0, place - 1), state.playerClubId, ...others.slice(place - 1)];
  for (const f of g.fixtures) {
    const homeBetter = order.indexOf(f.home) < order.indexOf(f.away);
    f.played = true;
    f.homeGoals = homeBetter ? 1 : 0;
    f.awayGoals = homeBetter ? 0 : 1;
  }
  playWeek(state);
}

describe('the off-season', () => {
  for (const nation of NATION_IDS) {
    it(`${nation}: playoffs are played in the off-season weeks, then next season's leagues balance`, () => {
      const s = newGame(nation, 3);
      playLeague(s);
      expect(s.phase).toBe('seasonEnd');
      expect(offWeek(s)).toBe(0);
      const po = s.playoffs!;
      const hasPlayoffs = po.brackets.length + po.swaps.length > 0;
      expect(po.settled).toBe(!hasPlayoffs);
      if (hasPlayoffs) expect(s.pendingGroups ?? null).toBeNull();
      let weeks = 0;
      while (!offseasonOver(s)) {
        playOffseasonWeek(s);
        weeks++;
      }
      expect(weeks).toBe(OFFSEASON_WEEKS);
      expect(po.settled).toBe(true);
      expect(s.pendingGroups).toBeTruthy();
      for (const b of po.brackets) expect(b.winner).toBeDefined();
      for (const sw of po.swaps) expect(sw.round!.ties[0].winner).toBeDefined();
      // Every tier sends up as many clubs as its rules say.
      for (const rule of NATIONS[nation].tiers) if (rule.tier > 1) expect(po.promoted[rule.tier - 1].length).toBeGreaterThanOrEqual(promotedCount(rule));
      beginNextSeason(s);
      expect(s.phase).toBe('season');
      expect(s.week).toBe(0);
      for (const g of s.groups) expect(g.clubIds.length, g.name).toBe(NATIONS[nation].tiers[g.tier - 1].size);
    });
  }

  it('time passes for a club with no matches: building work and recovery carry on, with no weekly money', () => {
    const s = newGame('ENG', 5);
    playLeague(s);
    expect(inPlayoffs(s)).toBe(false);
    expect(offseasonMatchNow(s)).toBeUndefined();
    s.stadium.projects.push({ kind: 'pitch', weeksLeft: 5, cost: 0 } as GameState['stadium']['projects'][number]);
    const pitch = s.stadium.pitch;
    const club = playerClub(s);
    const injured = Object.values(s.players).find((p) => p.clubId === club.id)!;
    injured.injuryWeeks = 3;
    const balance = club.finances.balance;
    const wagesBefore = club.finances.season['Player wages'];
    for (let i = 0; i < 4; i++) playOffseasonWeek(s);
    expect(s.stadium.pitch).toBe(pitch);
    expect(injured.injuryWeeks).toBe(0);
    playOffseasonWeek(s);
    expect(s.stadium.pitch).toBe(pitch + 1);
    expect(club.finances.season['Player wages']).toBe(wagesBefore);
    expect(club.finances.balance).toBe(balance);
    // Off-season weeks carry on the week count.
    expect(s.week).toBe(s.seasonWeeks + 5);
    expect(windowOpen(s)).toBe(true);
    // Starting the new season early plays the rest of the off-season in the background.
    const season = s.season;
    beginNextSeason(s);
    expect(s.season).toBe(season + 1);
    expect(s.continental!.winner).toBeDefined();
  });

  it("a club in the playoffs plays them week by week and learns its fate at the end", () => {
    const s = newGame('ENG', 8);
    rigLeague(s, 2);
    const summary = s.lastSeasonSummary!;
    expect(summary.position).toBe(2);
    expect(summary.playoffPending).toBe(true);
    expect(inPlayoffs(s)).toBe(true);
    expect(offseasonMatchesLeft(s)).toBe(true);
    const first = offseasonMatchNow(s)!;
    expect(first.competition).toBe('playoff');
    expect(first.week).toBe(0);
    const trophies = s.trophies.length;
    let matches = 0;
    while (offseasonMatchesLeft(s)) {
      if (!offseasonMatchNow(s)) {
        playOffseasonWeek(s);
        continue;
      }
      const r = playOffseasonMatch(s);
      expect([r.playerMatch!.home, r.playerMatch!.away]).toContain(s.playerClubId);
      matches++;
    }
    expect(matches).toBeGreaterThanOrEqual(1);
    expect(matches).toBe(playoffMatchesFor(s).length);
    // The club's fate is known as soon as its last tie is played, before the other playoffs finish.
    expect(summary.playoffPending).toBeUndefined();
    finishOffseason(s);
    expect(s.playoffs!.settled).toBe(true);
    const won = s.playoffs!.brackets.find((b) => b.seeds.includes(s.playerClubId))!.winner === s.playerClubId;
    expect(summary.outcome).toBe(won ? 'promoted' : 'stayed');
    expect(s.trophies.length).toBe(trophies + (won ? 1 : 0));
    expect(summary.playoffNotes.length).toBeGreaterThan(0);
    expect(summary.movements.length).toBeGreaterThan(0);
    beginNextSeason(s);
    expect(s.groups.find((g) => g.clubIds.includes(s.playerClubId))!.tier).toBe(won ? 4 : 5);
  });

  it('skipping straight to the next season plays the club\'s own playoff matches in the background', () => {
    const s = newGame('ENG', 9);
    rigLeague(s, 3);
    expect(s.lastSeasonSummary!.playoffPending).toBe(true);
    finishOffseason(s);
    expect(s.lastSeasonSummary!.playoffPending).toBeUndefined();
    expect(playoffMatchesFor(s).every((m) => m.played)).toBe(true);
    beginNextSeason(s);
    expect(s.phase).toBe('season');
  });

  it('a save from the summer before the off-season weeks carries on', () => {
    const s = newGame('GER', 4);
    playLeague(s);
    finishOffseason(s);
    // Saves from before had no playoffs record, the playoffs already decided and the week left at the season's end.
    delete s.playoffs;
    s.week = s.seasonWeeks;
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    migrate(old);
    expect(old.playoffs).toBeNull();
    expect(offWeek(old)).toBe(0);
    expect(offseasonMatchNow(old)).toBeUndefined();
    const pending = old.pendingGroups!;
    beginNextSeason(old);
    for (const g of old.groups) expect(g.clubIds).toEqual(pending[g.id]);
  });
});
