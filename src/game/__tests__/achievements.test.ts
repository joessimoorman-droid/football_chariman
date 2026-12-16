import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, careerAchievements, checkAchievements, noteMatch, seasonLines } from '../achievements';
import { promoteToFirstTeam } from '../academy';
import { beginNextSeason, playerClub, playerGroup, playWeek, refuseResignation, startSeason } from '../engine';
import { computeTable } from '../league';
import { absorbCareer, earnedCount, emptyProfile, mergeProfiles, profileFacts, readProfile } from '../profile';
import type { Difficulty, GameState, MatchResult } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(difficulty: Difficulty = 'Normal', seed = 11) {
  const s = createWorld({
    seed, slot: 1, nation: 'ENG', clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty, sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

const earned = (s: GameState) => Object.keys(careerAchievements(s).earned).sort();

/** Puts the chairman's club in a league of the given tier. */
function moveToTier(s: GameState, tier: number) {
  const me = s.playerClubId;
  const from = playerGroup(s);
  if (from.tier === tier) return;
  const to = s.groups.find((g) => g.tier === tier)!;
  const swap = to.clubIds[0];
  from.clubIds[from.clubIds.indexOf(me)] = swap;
  to.clubIds[0] = me;
}

/** Pretends the club finished these seasons, oldest first, and is now in `tierNow`. */
function finished(s: GameState, seasons: { tier: number; position: number }[], tierNow: number) {
  const club = playerClub(s);
  club.history = seasons.map((x, i) => ({ season: s.startSeason + i, tier: x.tier, position: x.position, group: 'League' }));
  s.season = s.startSeason + seasons.length;
  moveToTier(s, tierNow);
}

describe('the achievement list', () => {
  it('has unique ids, a known group and one way to earn each', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.length).toBe(30);
    for (const a of ACHIEVEMENTS) {
      expect(ACHIEVEMENT_GROUPS).toContain(a.group);
      expect([a.career, a.profile, a.moment].filter(Boolean).length, a.id).toBe(1);
      expect(a.how.endsWith('.'), a.id).toBe(true);
    }
  });

  it('keeps the achievements that span careers in the Nations group', () => {
    for (const a of ACHIEVEMENTS) expect(!!a.profile, a.id).toBe(a.group === 'Nations');
  });
});

describe('career checks', () => {
  it('earns nothing on day one, and checking twice changes nothing', () => {
    const s = newGame();
    expect(checkAchievements(s)).toEqual([]);
    expect(checkAchievements(s)).toEqual([]);
    expect(earned(s)).toEqual([]);
  });

  it('reads how each season ended from the league history', () => {
    const s = newGame();
    finished(s, [{ tier: 5, position: 1 }, { tier: 4, position: 12 }, { tier: 4, position: 24 }], 5);
    expect(seasonLines(s).map((x) => x.outcome)).toEqual(['promoted', 'stayed', 'relegated']);
  });

  it('gives the promotion achievements as the club climbs', () => {
    const s = newGame();
    finished(s, [{ tier: 5, position: 1 }], 4);
    expect(checkAchievements(s)).toEqual(['up_we_go']);
    finished(s, [{ tier: 5, position: 1 }, { tier: 4, position: 2 }], 3);
    expect(checkAchievements(s)).toEqual(['back_to_back']);
    finished(s, [{ tier: 5, position: 1 }, { tier: 4, position: 2 }, { tier: 3, position: 1 }, { tier: 2, position: 2 }], 1);
    expect(checkAchievements(s).sort()).toEqual(['rocket', 'top_flight']);
  });

  it('does not give Rocket for a slow climb', () => {
    const s = newGame();
    const slow = [5, 5, 5, 4, 4, 3, 2].map((tier) => ({ tier, position: 5 }));
    finished(s, slow, 1);
    const got = checkAchievements(s);
    expect(got).toContain('top_flight');
    expect(got).not.toContain('rocket');
  });

  it('gives the title achievements, and Debt free only without a loan', () => {
    const s = newGame();
    const top = { tier: 1, position: 1 };
    finished(s, [top], 1);
    expect(checkAchievements(s)).toEqual(expect.arrayContaining(['champions', 'debt_free']));
    expect(earned(s)).not.toContain('the_dynasty');
    finished(s, [top, top, top], 1);
    expect(checkAchievements(s)).toContain('the_dynasty');

    const borrowed = newGame();
    borrowed.loans.push({ id: 1, principal: 1000, weeklyPayment: 10, weeksLeft: 100, ratePct: 5 });
    checkAchievements(borrowed);
    borrowed.loans = [];
    finished(borrowed, [top], 1);
    const got = checkAchievements(borrowed);
    expect(got).toContain('champions');
    expect(got).not.toContain('debt_free');
  });

  it('gives the double only with the cup of the same season', () => {
    const s = newGame();
    const club = playerClub(s);
    moveToTier(s, 1);
    club.history = [{ season: s.season, tier: 1, position: 1, group: 'League' }];
    s.phase = 'seasonEnd';
    s.lastSeasonSummary = { season: s.season, tier: 1, groupName: 'League', position: 1, outcome: 'champions', objective: '', objectiveMet: true, playoffNotes: [], movements: [] };
    expect(checkAchievements(s)).not.toContain('the_double');
    s.cup!.winner = club.id;
    expect(checkAchievements(s)).toContain('the_double');
  });

  it('gives the record and money achievements from what the career has kept', () => {
    const s = newGame();
    s.record!.biggestWin = { us: 8, them: 1, opponent: 'Them', competition: 'League', season: s.season };
    s.record!.recordCrowd = { attendance: 51_000, opponent: 'Them', season: s.season };
    playerClub(s).finances.balance = 1_000_000;
    s.transferLog.push({ season: s.season, week: 3, playerName: 'A', fromName: 'Test FC', toName: 'B', fee: 10_000_000, direction: 'out' });
    s.trophies.push('Regional League North champions, 2026/27');
    expect(checkAchievements(s).sort()).toEqual(['first_million', 'full_house', 'selling_club', 'seventh_heaven', 'silverware']);
  });

  it('counts a season\'s profit once the next season has started', () => {
    const s = newGame();
    const f = playerClub(s).finances;
    f.history = [{ season: s.season, income: 100, spend: 50, balance: 0 }];
    expect(checkAchievements(s)).not.toContain('in_the_black');
    s.season += 1;
    expect(checkAchievements(s)).toContain('in_the_black');
    f.history = [0, 1, 2, 3, 4].map((i) => ({ season: s.startSeason + i, income: 100, spend: i === 2 ? 200 : 50, balance: 0 }));
    s.season = s.startSeason + 5;
    expect(checkAchievements(s)).not.toContain('five_in_the_black');
    f.history[2].spend = 50;
    expect(checkAchievements(s)).toContain('five_in_the_black');
  });

  it('gives the appearance and goal milestones from past seasons plus this one', () => {
    const s = newGame();
    const p = Object.values(s.players).find((x) => x.clubId === s.playerClubId && !x.academy)!;
    s.record!.players[p.id] = { name: 'Old Hand', position: 'ST', apps: 290, goals: 95, seasons: 8 };
    p.seasonApps = 9;
    p.seasonGoals = 5;
    expect(checkAchievements(s)).toEqual(['century']);
    p.seasonApps = 10;
    expect(checkAchievements(s)).toEqual(['club_legend']);
  });

  it('marks academy graduates and gives One of our own when one plays', () => {
    const s = newGame();
    const kid = Object.values(s.players).find((x) => x.clubId === s.playerClubId && !x.academy)!;
    kid.academy = true;
    expect(promoteToFirstTeam(s, kid.id)).toBeNull();
    expect(kid.homegrown).toBe(true);
    expect(checkAchievements(s)).toEqual([]);
    kid.seasonApps = 1;
    expect(checkAchievements(s)).toEqual(['one_of_our_own']);
  });

  it('gives Class act for five academy graduates starting a cup final', () => {
    const s = newGame();
    const squad = Object.values(s.players).filter((x) => x.clubId === s.playerClubId && !x.academy).slice(0, 11);
    const match = { home: s.playerClubId, away: 0, homeLineup: squad.map((p) => ({ playerId: p.id, slot: p.positions[0] })), awayLineup: [] } as unknown as MatchResult;
    const final = `${s.cup!.name} Final`;
    squad.slice(0, 4).forEach((p) => (p.homegrown = true));
    noteMatch(s, match, final);
    expect(earned(s)).toEqual([]);
    squad[4].homegrown = true;
    noteMatch(s, match, `${s.cup!.name} Semi-finals`);
    noteMatch(s, match);
    expect(earned(s)).toEqual([]);
    noteMatch(s, match, final);
    expect(earned(s)).toEqual(['class_act']);
  });

  it('gives Giant killers for knocking out a club two tiers above', () => {
    const s = newGame();
    const me = s.playerClubId;
    const tier4 = s.groups.find((g) => g.tier === 4)!.clubIds[0];
    const tier3 = s.groups.find((g) => g.tier === 3)!.clubIds[0];
    const tie = (away: number) => ({ id: 1, home: me, away, legs: [[1, 0]] as [number, number][], twoLegs: false, winner: me });
    s.cup!.rounds = [{ name: 'Round 1', weeks: [1], ties: [tie(tier4)], byes: [] }];
    expect(checkAchievements(s)).toEqual([]);
    s.cup!.rounds.push({ name: 'Round 2', weeks: [5], ties: [tie(tier3)], byes: [] });
    expect(checkAchievements(s)).toEqual(['giant_killers']);
  });

  it('gives Standing by him after five seasons with one manager, and starts again with a new one', () => {
    const s = newGame();
    checkAchievements(s);
    s.season += 4;
    expect(checkAchievements(s)).toEqual([]);
    playerClub(s).managerId = Object.values(s.managers).find((m) => m.id !== playerClub(s).managerId)!.id;
    s.season += 1;
    expect(checkAchievements(s)).toEqual([]);
    s.season += 5;
    expect(checkAchievements(s)).toEqual(['standing_by_him']);
  });

  it('gives Not today for a promotion after refusing to resign', () => {
    const s = newGame();
    finished(s, [{ tier: 5, position: 1 }], 4);
    checkAchievements(s);
    expect(earned(s)).not.toContain('not_today');
    refuseResignation(s);
    finished(s, [{ tier: 5, position: 1 }, { tier: 4, position: 1 }], 3);
    expect(checkAchievements(s)).toContain('not_today');
  });

  it('gives The great escape only in a league with relegation', () => {
    const s = newGame();
    careerAchievements(s).bottomAtHalfway = s.startSeason;
    finished(s, [{ tier: 5, position: 10 }], 5);
    expect(checkAchievements(s)).not.toContain('the_great_escape');
    const t = newGame();
    careerAchievements(t).bottomAtHalfway = t.startSeason + 1;
    finished(t, [{ tier: 5, position: 1 }, { tier: 4, position: 20 }], 4);
    expect(checkAchievements(t)).toContain('the_great_escape');
  });

  it('lets an Easy career earn only the first steps', () => {
    const s = newGame('Easy');
    s.record!.biggestWin = { us: 9, them: 0, opponent: 'Them', competition: 'League', season: s.season };
    s.trophies.push('Regional League North champions, 2026/27');
    finished(s, [{ tier: 5, position: 1 }, { tier: 4, position: 1 }], 3);
    expect(checkAchievements(s).sort()).toEqual(['silverware', 'up_we_go']);
  });
});

describe('a played season', () => {
  it('notes the halfway position, checks every week and survives the summer', () => {
    const s = newGame();
    const me = s.playerClubId;
    const games = playerGroup(s).fixtures.filter((f) => f.home === me || f.away === me).length;
    let halfwayLast: boolean | undefined;
    while (s.phase === 'season') {
      playWeek(s);
      const table = computeTable(playerGroup(s));
      const i = table.findIndex((r) => r.clubId === me);
      if (s.phase === 'season' && table[i].played === Math.floor(games / 2)) halfwayLast = i === table.length - 1;
    }
    expect(halfwayLast).not.toBeUndefined();
    expect(careerAchievements(s).bottomAtHalfway === s.season).toBe(halfwayLast);
    expect(careerAchievements(s).manager?.id).toBeDefined();
    const unbeaten = computeTable(playerGroup(s)).find((r) => r.clubId === me)!.lost === 0;
    expect(earned(s).includes('the_invincibles')).toBe(unbeaten);
    beginNextSeason(s);
    const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
    for (const id of earned(s)) expect(ids.has(id)).toBe(true);
    const went = seasonLines(s)[0].outcome;
    expect(earned(s).includes('up_we_go')).toBe(went === 'promoted');
  });
});

describe('the chairman profile', () => {
  it('takes in what a career earned, once', () => {
    const s = newGame();
    s.trophies.push('Regional League North champions, 2026/27');
    checkAchievements(s);
    const first = absorbCareer(emptyProfile(), s, 1000);
    expect(first.fresh).toEqual(['silverware']);
    expect(first.profile.achievements.silverware).toMatchObject({ at: 1000, club: 'Test FC', nation: 'ENG', season: s.season });
    expect(earnedCount(first.profile)).toBe(1);
    const again = absorbCareer(first.profile, s, 2000);
    expect(again.fresh).toEqual([]);
    expect(again.profile).toBe(first.profile);
  });

  it('keeps titles by nation and gives the achievements that span careers', () => {
    const nations = ['ENG', 'NED'];
    const eng = newGame('Normal');
    finished(eng, [{ tier: 1, position: 1 }], 1);
    checkAchievements(eng);
    let { profile, fresh } = absorbCareer(emptyProfile(), eng, 1, nations);
    expect(profile.titles.ENG.normal?.club).toBe('Test FC');
    expect(fresh).not.toContain('second_home');

    const ned = newGame('Hard');
    ned.nation = 'NED';
    finished(ned, [{ tier: 1, position: 1 }], 1);
    checkAchievements(ned);
    ({ profile, fresh } = absorbCareer(profile, ned, 2, nations));
    expect(fresh).toEqual(expect.arrayContaining(['second_home', 'around_the_world', 'the_hard_way']));
    expect(fresh).not.toContain('nothing_left_to_prove');
    expect(profileFacts(profile, nations)).toEqual({ nations, titles: ['ENG', 'NED'], hardTitles: ['NED'] });
  });

  it('does not keep a title won on Easy', () => {
    const s = newGame('Easy');
    finished(s, [{ tier: 1, position: 1 }], 1);
    checkAchievements(s);
    const { profile } = absorbCareer(emptyProfile(), s, 1);
    expect(profile.titles).toEqual({});
    expect(profile.achievements.champions).toBeUndefined();
  });

  it('merges two profiles by keeping everything, earliest first', () => {
    const mark = (at: number) => ({ at, club: 'A', nation: 'ENG', season: 2026 });
    const a = { ...emptyProfile(), achievements: { up_we_go: mark(5), silverware: mark(9) }, titles: { ENG: { normal: mark(9) } } };
    const b = { ...emptyProfile(), achievements: { up_we_go: mark(3), champions: mark(4) }, titles: { ENG: { hard: mark(7) }, NED: { normal: mark(8) } } };
    const m = mergeProfiles(a, b);
    expect(Object.keys(m.achievements).sort()).toEqual(['champions', 'silverware', 'up_we_go']);
    expect(m.achievements.up_we_go.at).toBe(3);
    expect(m.titles).toEqual({ ENG: { normal: mark(9), hard: mark(7) }, NED: { normal: mark(8) } });
  });

  it('reads anything that is not a profile as an empty one', () => {
    expect(readProfile(undefined)).toEqual(emptyProfile());
    expect(readProfile('nonsense')).toEqual(emptyProfile());
    expect(readProfile({ achievements: { up_we_go: { at: 1, club: 'A', nation: 'ENG', season: 2026 } } }).titles).toEqual({});
  });
});
