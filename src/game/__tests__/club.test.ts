import { describe, expect, it } from 'vitest';
import { academyOf, academyPlaces, ACADEMY_LEAVE_AGE, firstTeamOf, promoteToFirstTeam, youthIntake } from '../academy';
import { beginNextSeason, playerClub, playWeek, refuseResignation, resign, startSeason } from '../engine';
import { appointManager, buyoutFee, isCaretaker, managerMarket, managerWageDemand } from '../managers';
import { acceptSponsor, loanLimit, payOffLoan, sponsorIncome, takeLoan } from '../money';
import { Rng } from '../rng';
import { fullCapacity, projectOptions, stadiumCapacity, startProject, wouldCloseGround } from '../stadium';
import type { GameState } from '../types';
import { createWorld, PRESETS } from '../worldgen';

function newGame(seed = 5, nation: GameState['nation'] = 'ENG') {
  const s = createWorld({
    seed, slot: 1, nation, clubName: 'Test FC', town: 'Test',
    kit: { primary: '#d62828', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(s);
  return s;
}

function playSeason(s: GameState) {
  while (s.phase === 'season') playWeek(s);
}

describe('stadium', () => {
  it('starts with four stands matching the club capacity', () => {
    const s = newGame();
    expect(s.stadium.stands).toHaveLength(4);
    expect(stadiumCapacity(s.stadium)).toBe(playerClub(s).stadiumCapacity);
    expect(fullCapacity(s.stadium)).toBeGreaterThan(0);
  });

  it('builds a stand expansion over several weeks and adds capacity', () => {
    const s = newGame();
    playerClub(s).finances.balance = 50_000_000;
    const before = fullCapacity(s.stadium);
    const o = projectOptions(s).find((x) => x.kind === 'capacity' && !x.blocked)!;
    expect(wouldCloseGround(s, o)).toBe(false);
    expect(startProject(s, o)).toBeNull();
    // While building, that stand holds fewer fans.
    expect(stadiumCapacity(s.stadium)).toBeLessThan(before);
    expect(projectOptions(s).find((x) => x.stand === o.stand && x.kind === 'capacity')!.blocked).toBeTruthy();
    for (let i = 0; i < o.weeks; i++) playWeek(s);
    expect(s.stadium.projects).toHaveLength(0);
    expect(fullCapacity(s.stadium)).toBeGreaterThan(before);
    expect(playerClub(s).stadiumCapacity).toBe(fullCapacity(s.stadium));
  });

  it('refuses projects the club cannot afford', () => {
    const s = newGame();
    playerClub(s).finances.balance = 10;
    const o = projectOptions(s)[0];
    expect(startProject(s, o)).toMatch(/afford/);
  });

  it('raises the academy level through a building project', () => {
    const s = newGame();
    playerClub(s).finances.balance = 50_000_000;
    const before = playerClub(s).academy;
    const o = projectOptions(s).find((x) => x.kind === 'academy')!;
    expect(startProject(s, o)).toBeNull();
    for (let i = 0; i < o.weeks; i++) playWeek(s);
    expect(playerClub(s).academy).toBe(before + 1);
  });
});

describe('sponsors and loans', () => {
  it('offers deals for every slot and pays the one you accept', () => {
    const s = newGame();
    const slots = new Set(s.sponsorOffers.map((o) => o.slot));
    expect(slots.size).toBe(5);
    const naming = s.sponsorOffers.find((o) => o.slot === 'Stadium name')!;
    acceptSponsor(s, naming.id);
    expect(s.stadium.name).toContain(naming.company);
    expect(sponsorIncome(s)).toBe(naming.perWeek);
    expect(s.sponsorOffers.some((o) => o.slot === 'Stadium name')).toBe(false);
  });

  it('lends up to a limit and charges weekly repayments', () => {
    const s = newGame();
    const limit = loanLimit(s);
    expect(limit).toBeGreaterThan(0);
    expect(takeLoan(s, limit * 2, 3)).toMatch(/lend/i);
    const balance = playerClub(s).finances.balance;
    expect(takeLoan(s, Math.round(limit / 2), 3)).toBeNull();
    expect(playerClub(s).finances.balance).toBeGreaterThan(balance);
    const loan = s.loans[0];
    const weeks = loan.weeksLeft;
    expect(loan.weeklyPayment).toBeGreaterThan(0);
    playWeek(s);
    expect(s.loans[0].weeksLeft).toBe(weeks - 1);
    playerClub(s).finances.balance = 100_000_000;
    expect(payOffLoan(s, loan.id)).toBeNull();
    expect(s.loans).toHaveLength(0);
  });

  it('applies an embargo then a forced sale when the club stays in the red', () => {
    const s = newGame();
    playerClub(s).finances.balance = -50_000_000;
    const squadBefore = firstTeamOf(s).length;
    for (let i = 0; i < 17 && s.phase === 'season'; i++) playWeek(s);
    expect(s.overdraftWeeks).toBeGreaterThanOrEqual(16);
    expect(s.news.some((n) => n.title === 'Forced sale')).toBe(true);
    expect(firstTeamOf(s).length).toBeLessThan(squadBefore + 1);
  });

  it('warns in advance and pops up an alert before and when the board forces a sale', () => {
    const s = newGame();
    playerClub(s).finances.balance = -50_000_000;
    const seen: string[] = [];
    let soldWeek = -1;
    for (let i = 0; i < 17 && s.phase === 'season'; i++) {
      playWeek(s);
      for (const a of s.alerts ?? []) if (a.kind === 'finance') seen.push(a.title);
      if (soldWeek < 0 && (s.alerts ?? []).some((a) => a.title === 'Forced sale')) soldWeek = s.overdraftWeeks;
      s.alerts = [];
    }
    expect(seen[0]).toBe('The club is in the red');
    expect(seen).toContain('Transfer embargo');
    expect(seen).toContain('Forced sale in 4 weeks');
    expect(seen).toContain('Final warning: forced sale next week');
    expect(seen).toContain('Forced sale');
    expect(seen.indexOf('Final warning: forced sale next week')).toBeLessThan(seen.indexOf('Forced sale'));
    expect(soldWeek).toBe(16);
  });
});

describe('managers', () => {
  it('lists free and employed managers and can appoint a free one', () => {
    const s = newGame();
    const market = managerMarket(s);
    expect(s.freeManagers.length).toBeGreaterThan(0);
    const free = market.find((x) => !x.clubName && !x.refuses)!;
    playerClub(s).finances.balance = 50_000_000;
    const old = playerClub(s).managerId;
    expect(appointManager(s, free.manager.id, 1, 2)).toMatch(/wants/);
    expect(appointManager(s, free.manager.id, managerWageDemand(s, free.manager), 2)).toBeNull();
    expect(playerClub(s).managerId).toBe(free.manager.id);
    expect(s.freeManagers).toContain(old);
  });

  it('buys out a manager from another club, which then appoints a replacement', () => {
    const s = newGame();
    playerClub(s).finances.balance = 50_000_000;
    const target = managerMarket(s).find((x) => x.clubName)!;
    const owner = Object.values(s.clubs).find((c) => c.managerId === target.manager.id)!;
    const balance = playerClub(s).finances.balance;
    expect(appointManager(s, target.manager.id, managerWageDemand(s, target.manager), 3)).toBeNull();
    expect(owner.managerId).not.toBe(target.manager.id);
    expect(playerClub(s).finances.balance).toBeLessThanOrEqual(balance - buyoutFee(target.manager));
  });

  it('replaces a caretaker without paying off a contract', () => {
    const s = newGame();
    const current = s.managers[playerClub(s).managerId];
    current.name += ' (caretaker)';
    expect(isCaretaker(current)).toBe(true);
    const free = managerMarket(s).find((x) => !x.clubName && !x.refuses)!;
    const wage = managerWageDemand(s, free.manager);
    playerClub(s).finances.balance = 0;
    expect(appointManager(s, free.manager.id, wage, 2)).toBeNull();
    expect(playerClub(s).finances.balance).toBe(0);
    expect(playerClub(s).managerId).toBe(free.manager.id);
    expect(s.freeManagers).not.toContain(current.id);
  });

  it('replaces a caretaker with a free agent while overdrawn', () => {
    const s = newGame();
    s.managers[playerClub(s).managerId].name += ' (caretaker)';
    const free = managerMarket(s).find((x) => !x.clubName && !x.refuses)!;
    playerClub(s).finances.balance = -2_000_000;
    expect(appointManager(s, free.manager.id, managerWageDemand(s, free.manager), 2)).toBeNull();
    expect(playerClub(s).finances.balance).toBe(-2_000_000);
    expect(playerClub(s).managerId).toBe(free.manager.id);
  });
});

describe('youth academy', () => {
  it('takes in youngsters up to the academy places and can promote them', () => {
    const s = newGame();
    const kids = youthIntake(s, new Rng(9));
    expect(kids.length).toBeGreaterThanOrEqual(3);
    expect(academyOf(s).length).toBeLessThanOrEqual(academyPlaces(playerClub(s).academy));
    expect(kids.every((k) => k.age >= 15 && k.age <= 17 && k.academy)).toBe(true);
    const first = firstTeamOf(s).length;
    expect(promoteToFirstTeam(s, kids[0].id)).toBeNull();
    expect(firstTeamOf(s).length).toBe(first + 1);
  });

  it('brings in an intake during the season, and plays two full seasons with everything running', () => {
    const s = newGame(11, 'GER');
    acceptSponsor(s, s.sponsorOffers[0].id);
    playSeason(s);
    expect(s.news.some((n) => n.title === 'Youth intake arrives')).toBe(true);
    beginNextSeason(s);
    playSeason(s);
    expect(s.phase).toBe('seasonEnd');
    beginNextSeason(s);
    // Every club still has a manager.
    for (const c of Object.values(s.clubs)) expect(s.managers[c.managerId]).toBeTruthy();
  });

  it('warns ahead of academy youngsters leaving, and pops up when they go', () => {
    const s = newGame();
    const kids = youthIntake(s, new Rng(9));
    const old = kids[0];
    old.age = ACADEMY_LEAVE_AGE - 1;
    const titles: string[] = [];
    const warnedAt: number[] = [];
    while (s.phase === 'season') {
      playWeek(s);
      for (const a of s.alerts ?? []) if (a.kind === 'youth' && a.body.includes(old.lastName)) {
        titles.push(a.title);
        warnedAt.push(s.seasonWeeks - s.week);
      }
      s.alerts = [];
    }
    expect(titles).toContain('Youngsters about to leave the academy');
    expect(titles).toContain('Last chance to keep academy youngsters');
    // The first warning comes with four league weeks still to play.
    expect(warnedAt[0]).toBe(4);
    beginNextSeason(s);
    expect(s.players[old.id]?.clubId ?? 0).not.toBe(s.playerClubId);
    expect((s.alerts ?? []).some((a) => a.title === 'Youngsters leave the academy' && a.body.includes(old.lastName))).toBe(true);
  });
});

describe('expiring contracts', () => {
  it('pops up ahead of contracts running out, loaned-out players included, and when they leave', () => {
    const s = newGame();
    const mine = firstTeamOf(s);
    const [home, away] = [mine[0], mine[1]];
    home.contractYears = 1;
    away.contractYears = 1;
    away.loan = { clubId: 0, clubName: 'Loan Town', tier: 5, startRating: away.rating, apps: 0, goals: 0, endsAt: 1e9 } as NonNullable<typeof away.loan>;
    const titles: string[] = [];
    while (s.phase === 'season') {
      playWeek(s);
      for (const a of s.alerts ?? []) if (a.kind === 'contract' && a.body.includes(home.lastName) && a.body.includes('Loan Town')) titles.push(a.title);
      s.alerts = [];
    }
    expect(titles).toEqual(['Contracts running out', 'Last chance to renew contracts']);
    beginNextSeason(s);
    expect(s.players[home.id]?.clubId ?? 0).not.toBe(s.playerClubId);
    expect(s.players[away.id]?.clubId ?? 0).not.toBe(s.playerClubId);
    expect((s.alerts ?? []).some((a) => a.title === 'Contracts expired' && a.body.includes(away.lastName))).toBe(true);
  });
});

describe('the board', () => {
  it('can ask you to resign, and resigning ends the career with a summary', () => {
    const s = newGame();
    s.boardTrust = 5;
    playerClub(s).fanMood = 5;
    playWeek(s);
    expect(s.resignRequest).toBe(true);
    refuseResignation(s);
    expect(s.resignRequest).toBe(false);
    playWeek(s);
    expect(s.resignRequest).toBe(false);
    resign(s);
    expect(s.career).not.toBeNull();
    expect(s.career!.startSeason).toBe(2026);
  });
});
