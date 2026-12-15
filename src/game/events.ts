// Random club events: things that happen around the club between matches.
//
// Two kinds:
// - Choice events stop the week until the chairman picks an answer. Every
//   event has at least one answer that keeps the damage small, so they test
//   how you adapt without punishing you hard.
// - News events just happen and show up in the news feed.
//
// Events never hold functions in the save: a pending event stores its key, the
// ids and amounts it was built around, and the answer texts. Answering looks
// the event up again by key.

import { addBond, canAddFeud, DRESSING_ROOM, pickPair, requestCandidate } from './dressingRoom';
import { clubWageFor, difficultyOf, roundNice, TIER_QUALITY } from './config';
import { addMoney, defaultTicketPrice, formatMoney, formatWage } from './finance';
import { adjustRelation } from './managers';
import { bigStadiumOffer, currentCupTie, moveTieToBigStadium } from './cups';
import { NATIONS } from './nations';
import { nameTaken } from './nameRegistry';
import { createPlayer, fullName, SQUAD_TEMPLATE } from './players';
import { isBigMove, playerValue, rejectBid, sellPlayer, windowOpen } from './transfers';
import { Rng } from './rng';
import type { Club, ClubEffect, ClubEvents, EventChoice, GameState, IncomingBid, Manager, NewsItem, PendingEvent, Player, Personality } from './types';

export const EVENTS = {
  /** Chance each week of a choice event, once the gap below has passed. */
  choiceChance: 0.2,
  /** Weeks between two choice events, at least. */
  minChoiceGap: 3,
  /** Chance each week of a news event. */
  newsChance: 0.12,
  /** Weeks before the same event can happen again. */
  defaultCooldown: 40,
  /** Weekly chance that a very unhappy player hands in a transfer request. */
  requestChance: 0.3,
  /** After you turn down a bid from a bigger club: chance by personality that the player pushes for the move (scaled by the difficulty's ambition and loyalty). */
  bigMoveChance: { Mercenary: 0.6, Ego: 0.5, Hothead: 0.35, Leader: 0.25, 'Team player': 0.2, Loyal: 0.05 } as Record<Personality, number>,
  /** How much the buyer raises its bid when the player pushes for the move. */
  bigMoveRaise: 1.2,
  /** Morale a player loses when you block the move a second time (scaled by ambition). */
  bigMoveRefusedMorale: 20,
  /** Weekly chance of a feud on top of the random events. */
  feudChance: 0.04,
};

type Tone = NewsItem['tone'];
type Data = Record<string, number | string>;

interface Ctx {
  s: GameState;
  rng: Rng;
  club: Club;
  manager: Manager;
  tier: number;
  /** Money scale for this club: about a week of player wages. */
  unit: number;
}

interface Outcome {
  text: string;
  tone: Tone;
}

interface ChoiceDef {
  label: string;
  hint: (c: Ctx, d: Data) => string;
  /** Paid up front when the answer is picked. */
  cost?: (c: Ctx, d: Data) => number;
  apply: (c: Ctx, d: Data) => Outcome;
}

interface EventDef {
  key: string;
  weight: number;
  cooldown?: number;
  /** Builds the event's data, or returns null when it cannot happen now. */
  setup?: (c: Ctx) => Data | null;
  title: (c: Ctx, d: Data) => string;
  body: (c: Ctx, d: Data) => string;
  /** Choice events. */
  choices?: ChoiceDef[];
  /** News events: happens straight away. */
  news?: (c: Ctx, d: Data) => Outcome;
}

// ---------- helpers ----------

/** A week counter that keeps growing across seasons. */
export function eventWeek(state: GameState): number {
  return state.season * 64 + state.week;
}

export function eventsOf(state: GameState): ClubEvents {
  state.events ??= { pending: null, lastSeen: {}, lastChoiceAt: -99, effects: [] };
  return state.events;
}

function tierOf(state: GameState): number {
  return state.groups.find((g) => g.clubIds.includes(state.playerClubId))?.tier ?? 5;
}

function firstTeam(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === state.playerClubId && !p.academy && !p.loan);
}

/**
 * About a week of player wages, a bit more for a club with money in the bank,
 * so events matter at every level without ever being ruinous.
 */
function moneyUnit(state: GameState): number {
  const wages = firstTeam(state).reduce((s, p) => s + p.wage, 0);
  const floor = 800 * NATIONS[state.nation].money;
  const balance = Math.max(0, state.clubs[state.playerClubId].finances.balance);
  return roundNice(Math.max(floor, wages, Math.min(balance * 0.02, wages * 3)));
}

function ctxFor(state: GameState, rng: Rng): Ctx {
  const club = state.clubs[state.playerClubId];
  return { s: state, rng, club, manager: state.managers[club.managerId], tier: tierOf(state), unit: moneyUnit(state) };
}

const m = (c: Ctx, n: number) => formatMoney(c.s, n);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function cash(c: Ctx, amount: number): void {
  if (amount) addMoney(c.club, amount > 0 ? 'One-off income' : 'One-off costs', Math.round(amount));
}
function fans(c: Ctx, d: number): void {
  c.club.fanMood = clamp(c.club.fanMood + d, 5, 100);
}
function board(c: Ctx, d: number): void {
  c.s.boardTrust = clamp(c.s.boardTrust + d, 0, 100);
}
function morale(p: Player, d: number): void {
  p.morale = clamp(p.morale + d, 5, 100);
}
function effect(c: Ctx, kind: ClubEffect['kind'], mult: number, weeks: number, label: string): void {
  eventsOf(c.s).effects.push({ kind, mult, weeksLeft: weeks, label });
}
function player(c: Ctx, d: Data, key = 'playerId'): Player | undefined {
  const p = c.s.players[d[key] as number];
  return p && p.clubId === c.s.playerClubId ? p : undefined;
}
function refusedMorale(c: Ctx): number {
  return Math.round(EVENTS.bigMoveRefusedMorale * difficultyOf(c.s).ambition);
}
function pct(mult: number): string {
  return `${mult > 1 ? '+' : ''}${Math.round((mult - 1) * 100)}%`;
}

/** Players who are around and fit enough to be the subject of a story. */
function pickPlayer(c: Ctx, filter: (p: Player) => boolean = () => true, prefer?: (p: Player) => boolean): Player | undefined {
  const pool = firstTeam(c.s).filter((p) => p.injuryWeeks === 0 && filter(p));
  if (!pool.length) return undefined;
  const preferred = prefer ? pool.filter(prefer) : [];
  return c.rng.pick(preferred.length && c.rng.chance(0.7) ? preferred : pool);
}

const TRADES = ['scrap metal', 'kebab shops', 'property', 'used cars', 'a delivery app', 'wind farms', 'garden centres', 'the lottery'];
const INVESTOR_FIRST = ['Victor', 'Marta', 'Gerald', 'Ilse', 'Rodrigo', 'Fenna', 'Bruno', 'Clara'];
const INVESTOR_LAST = ['Stroud', 'Vance', 'Okafor', 'Delacroix', 'Brandt', 'Moretti', 'Haas', 'Quint'];
const BANDS = ['The Velvet Kettles', 'Northern Static', 'Paper Lanterns', 'Saint Pebble', 'Glass Harbour', 'The Loud Minority'];
const CELEBS = ['a famous pop star', 'a reality TV favourite', 'an Oscar-nominated actor', 'a world champion boxer', 'a chart-topping rapper'];

// ---------- the events ----------

const DEFS: EventDef[] = [
  // ----- money -----
  {
    key: 'investor',
    weight: 6,
    cooldown: 60,
    setup: (c) => ({ name: `${c.rng.pick(INVESTOR_FIRST)} ${c.rng.pick(INVESTOR_LAST)}`, trade: c.rng.pick(TRADES), amount: roundNice(c.unit * c.rng.range(4, 6)) }),
    title: () => 'A local investor wants in',
    body: (c, d) => `${d.name}, who made a fortune in ${d.trade}, offers ${m(c, d.amount as number)} for a small stake in the club and a seat on the board.`,
    choices: [
      {
        label: 'Take the money',
        hint: (c, d) => `+${m(c, d.amount as number)}, board trust −4`,
        apply: (c, d) => {
          cash(c, d.amount as number);
          board(c, -4);
          return { text: `${d.name} joins the board and the money is in the bank. Some directors grumble about sharing power.`, tone: 'good' };
        },
      },
      {
        label: 'Turn it down',
        hint: () => 'Board trust +2',
        apply: (_c, d) => {
          board(_c, 2);
          return { text: `You thank ${d.name} politely. The board likes that the club stays in its hands.`, tone: 'neutral' };
        },
      },
    ],
  },
  {
    key: 'floodlights',
    weight: 6,
    title: () => 'Floodlights fail',
    body: () => 'Half the floodlights went dark during an evening training session. The electrician says it needs proper work, but a cheap patch might hold.',
    choices: [
      {
        label: 'Fix them properly',
        hint: (c) => `−${m(c, c.unit)}`,
        cost: (c) => c.unit,
        apply: () => ({ text: 'New wiring and bulbs. The lights are brighter than ever.', tone: 'neutral' }),
      },
      {
        label: 'Patch them up',
        hint: (c) => `−${m(c, Math.round(c.unit * 0.2))}, might fail again`,
        cost: (c) => Math.round(c.unit * 0.2),
        apply: (c) => {
          if (c.rng.chance(0.6)) return { text: 'The patch holds. Money saved.', tone: 'good' };
          cash(c, -c.unit);
          fans(c, -5);
          return { text: `The lights went out again on match night. Fans sat in the dark for twenty minutes and the league fined you ${m(c, c.unit)}.`, tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'charity_match',
    weight: 5,
    title: () => 'Charity match invitation',
    body: () => 'The local hospital asks the club to play a charity match to raise money for a new children\'s ward.',
    choices: [
      {
        label: 'Send the first team',
        hint: () => 'Fans +6, reputation +1, players tired',
        apply: (c) => {
          fans(c, 6);
          c.club.reputation = clamp(c.club.reputation + 1, 1, 100);
          for (const p of firstTeam(c.s)) p.fitness = clamp(p.fitness - 10, 40, 100);
          return { text: 'A sell-out crowd and a big cheque for the hospital. The players are a bit leggy, but the town loves you.', tone: 'good' };
        },
      },
      {
        label: 'Send the youngsters',
        hint: () => 'Fans +2',
        apply: (c) => {
          fans(c, 2);
          return { text: 'The academy kids put on a show. A nice day out.', tone: 'good' };
        },
      },
      {
        label: 'Decline',
        hint: () => 'Fans −2',
        apply: (c) => {
          fans(c, -2);
          return { text: 'The local paper notes that the club was "too busy" to help.', tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'tv_documentary',
    weight: 4,
    cooldown: 80,
    setup: (c) => ({ fee: roundNice(c.unit * 2) }),
    title: () => 'A film crew wants a documentary',
    body: (c) => `A streaming service wants to follow ${c.club.name} for a fly-on-the-wall documentary. ${c.manager.name} is not keen on cameras in the dressing room.`,
    choices: [
      {
        label: 'Let them film',
        hint: (c, d) => `+${m(c, d.fee as number)}, shirt sales +25% for 8 weeks, manager −6`,
        apply: (c, d) => {
          cash(c, d.fee as number);
          effect(c, 'merch', 1.25, 8, 'Documentary buzz');
          adjustRelation(c.s, -6);
          return { text: `The cameras roll. Shirt sales are booming, but ${c.manager.name} keeps slamming the dressing room door on them.`, tone: 'good' };
        },
      },
      {
        label: 'Say no',
        hint: () => 'Manager +3',
        apply: (c) => {
          adjustRelation(c.s, 3);
          return { text: `${c.manager.name} is grateful you kept the cameras out.`, tone: 'neutral' };
        },
      },
    ],
  },

  // ----- stadium -----
  {
    key: 'pitch_fungus',
    weight: 5,
    setup: (c) => (c.s.stadium.pitch >= 2 ? {} : null),
    title: () => 'Fungus on the pitch',
    body: () => 'Brown patches are spreading across the pitch. The groundsman can relay the worst areas or try a cheaper treatment.',
    choices: [
      {
        label: 'Relay the turf',
        hint: (c) => `−${m(c, Math.round(c.unit * 1.5))}`,
        cost: (c) => Math.round(c.unit * 1.5),
        apply: () => ({ text: 'Fresh turf goes down. The pitch looks like a carpet again.', tone: 'neutral' }),
      },
      {
        label: 'Treat it and hope',
        hint: () => 'Free, 50% the pitch gets worse',
        apply: (c) => {
          if (c.rng.chance(0.5)) return { text: 'The treatment works. The groundsman is a hero.', tone: 'good' };
          c.s.stadium.pitch = Math.max(1, c.s.stadium.pitch - 1);
          return { text: 'The fungus wins. The pitch drops a level; you can upgrade it again under Club → Stadium.', tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'storm',
    weight: 5,
    setup: (c) => ({ stand: c.rng.pick(c.s.stadium.stands).name, cost: roundNice(c.unit * 2) }),
    title: (_c, d) => `Storm damage to the ${d.stand} Stand`,
    body: (c, d) => `High winds ripped panels off the ${d.stand} Stand. Repairs will cost about ${m(c, d.cost as number)}. The insurer might pay, but they are known for being difficult.`,
    choices: [
      {
        label: 'Pay for repairs now',
        hint: (c, d) => `−${m(c, d.cost as number)}`,
        cost: (_c, d) => d.cost as number,
        apply: () => ({ text: 'The builders are in and out within a week.', tone: 'neutral' }),
      },
      {
        label: 'Claim on the insurance',
        hint: () => 'Probably free, could cost more',
        apply: (c, d) => {
          if (c.rng.chance(0.65)) return { text: 'The insurer pays out in full. Not a penny from the club.', tone: 'good' };
          const bill = Math.round((d.cost as number) * 1.25);
          cash(c, -bill);
          fans(c, -2);
          return { text: `The claim was rejected after weeks of arguing. The repairs cost ${m(c, bill)} in the end, and the delay annoyed the fans.`, tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'concert',
    weight: 4,
    setup: (c) => (c.s.stadium.projects.length ? null : { band: c.rng.pick(BANDS), fee: roundNice(c.unit * c.rng.range(2, 3.5)) }),
    title: (_c, d) => `${d.band} want to play your ground`,
    body: (c, d) => `The band are touring and want ${c.s.stadium.name} for a summer-style gig. They offer ${m(c, d.fee as number)}. The groundsman is worried about the pitch.`,
    choices: [
      {
        label: 'Host the concert',
        hint: (c, d) => `+${m(c, d.fee as number)}, fans +2, pitch might suffer`,
        apply: (c, d) => {
          cash(c, d.fee as number);
          fans(c, 2);
          if (c.s.stadium.pitch > 1 && c.rng.chance(0.35)) {
            c.s.stadium.pitch--;
            return { text: `A great night, and good money. But thousands of dancing fans churned up the pitch, which drops a level.`, tone: 'neutral' };
          }
          return { text: `A great night, good money, and the pitch survived.`, tone: 'good' };
        },
      },
      {
        label: 'Decline',
        hint: () => 'Nothing changes',
        apply: () => ({ text: 'The band play somewhere else.', tone: 'neutral' }),
      },
    ],
  },

  // ----- players -----
  {
    // Also raised by the dressing room itself, see eventsWeek.
    key: 'feud',
    weight: 6,
    cooldown: 12,
    setup: (c) => {
      if (!canAddFeud(c.s)) return null;
      const pair = pickPair(c.s, c.rng, 'feud');
      return pair ? { a: pair[0].id, b: pair[1].id } : null;
    },
    title: (c, d) => {
      const a = c.s.players[d.a as number];
      const b = c.s.players[d.b as number];
      if (a.positions[0] === 'ST' && b.positions[0] === 'ST') return 'Your strikers refuse to pass to each other';
      return `${a.lastName} and ${b.lastName} fall out`;
    },
    body: (c, d) => {
      const a = c.s.players[d.a as number];
      const b = c.s.players[d.b as number];
      const why =
        a.positions[0] === b.positions[0]
          ? `Both want the ${a.positions[0]} shirt, and it boiled over in training.`
          : a.personality === 'Ego' || b.personality === 'Ego'
            ? 'It started over who takes the free kicks and ended with a shove in the car park.'
            : 'A tackle in training led to words, and the words led to a scuffle.';
      return `${fullName(a)} and ${fullName(b)} are not speaking. ${why} A feud splits the dressing room and hurts the chemistry of both.`;
    },
    choices: [
      {
        label: 'Bring in a mediator',
        hint: (c) => `−${m(c, Math.round(c.unit * 0.5))}, settles it`,
        cost: (c) => Math.round(c.unit * 0.5),
        apply: (c, d) => {
          const a = player(c, d, 'a');
          const b = player(c, d, 'b');
          if (a) morale(a, 4);
          if (b) morale(b, 4);
          return { text: 'A sports psychologist gets them in a room. They leave shaking hands.', tone: 'good' };
        },
      },
      {
        label: 'Sit them down yourself',
        hint: () => 'Usually works',
        apply: (c, d) => {
          const a = player(c, d, 'a');
          const b = player(c, d, 'b');
          if (c.rng.chance(0.6) || !a || !b) return { text: 'Some straight talking from the chairman. They agree to put the team first.', tone: 'good' };
          addBond(c.s, 'feud', a, b);
          return { text: `The talk ends in shouting. ${a.lastName} and ${b.lastName} now have a proper feud. See Squad → Dressing room.`, tone: 'bad' };
        },
      },
      {
        label: 'Let them sort it out',
        hint: () => 'A feud starts',
        apply: (c, d) => {
          const a = player(c, d, 'a');
          const b = player(c, d, 'b');
          if (a && b) addBond(c.s, 'feud', a, b);
          return { text: 'You stay out of it. The two of them keep their distance, and the rest of the squad is picking sides.', tone: 'bad' };
        },
      },
    ],
  },
  {
    // Raised by the dressing room when a player is very unhappy, never at random.
    key: 'transfer_request',
    weight: 0,
    cooldown: 6,
    setup: (c) => {
      const p = requestCandidate(c.s);
      return p ? { playerId: p.id } : null;
    },
    title: (c, d) => `${fullName(c.s.players[d.playerId as number])} hands in a transfer request`,
    body: (c, d) => {
      const p = c.s.players[d.playerId as number];
      return `${p.lastName} is fed up and wants to leave. Clubs will hear about it, so his value drops either way. Refuse, and he stays, but brings the dressing room down with him.`;
    },
    choices: [
      {
        label: 'Put him on the list',
        hint: () => 'He calms down, value drops',
        apply: (c, d) => {
          const p = player(c, d);
          if (!p) return { text: 'He has already gone.', tone: 'neutral' };
          p.transferRequest = 'listed';
          p.listed = true;
          morale(p, 12);
          return { text: `${p.lastName} is on the transfer list and relieved. Expect bids around ${Math.round(DRESSING_ROOM.requestValueFactor * 75)}% of what he used to be worth.`, tone: 'neutral' };
        },
      },
      {
        label: 'Promise him a bigger role',
        hint: () => 'Might win him round',
        apply: (c, d) => {
          const p = player(c, d);
          if (!p) return { text: 'He has already gone.', tone: 'neutral' };
          if (c.rng.chance(0.5)) {
            morale(p, 25);
            return { text: `${p.lastName} tears up the request and promises to fight for his place.`, tone: 'good' };
          }
          p.transferRequest = 'refused';
          return { text: `${p.lastName} doesn't buy it. He stays, unhappy, and makes sure everyone knows.`, tone: 'bad' };
        },
      },
      {
        label: 'Refuse',
        hint: () => 'He stays, the dressing room suffers',
        apply: (c, d) => {
          const p = player(c, d);
          if (!p) return { text: 'He has already gone.', tone: 'neutral' };
          p.transferRequest = 'refused';
          morale(p, -5);
          board(c, 1);
          return { text: `"He has a contract," you say. ${p.lastName} stays, sulking. His mood will spread unless it lifts.`, tone: 'bad' };
        },
      },
    ],
  },
  {
    // Raised when you turn down a bid from a bigger club, never at random.
    key: 'big_move',
    weight: 0,
    cooldown: 0,
    // In play it is raised by rejectIncomingBid with the real bid; this setup
    // (your best player, a top-tier club) only serves buildEvent.
    setup: (c) => {
      const p = firstTeam(c.s).sort((a, b) => b.rating - a.rating)[0];
      const buyerId = c.s.groups.find((g) => g.tier === 1)?.clubIds[0];
      if (!p || !buyerId) return null;
      return { playerId: p.id, buyerId, buyerName: c.s.clubs[buyerId].name, fee: roundNice(playerValue(p) * EVENTS.bigMoveRaise) };
    },
    title: (c, d) => `${fullName(c.s.players[d.playerId as number])} wants the move to ${d.buyerName}`,
    body: (c, d) => {
      const p = c.s.players[d.playerId as number];
      return `${p.lastName} has heard about the bid you turned down and is knocking on your door: this is the move of his career. ${d.buyerName} have come back with ${m(c, d.fee as number)}, 20% more than before. Say no again and he will not take it well.`;
    },
    choices: [
      {
        label: 'Sell him',
        hint: (c, d) => `+${m(c, d.fee as number)}, he leaves`,
        apply: (c, d) => {
          const p = player(c, d);
          if (!p) return { text: 'He has already gone.', tone: 'neutral' };
          if (!windowOpen(c.s)) return { text: `The window has shut before the deal could be done. ${p.lastName} stays, disappointed.`, tone: 'neutral' };
          sellPlayer(c.s, p, d.buyerId as number, d.buyerName as string, d.fee as number);
          return { text: `${p.lastName} gets his big move. ${d.buyerName} pay ${m(c, d.fee as number)}.`, tone: 'neutral' };
        },
      },
      {
        label: 'Refuse again',
        hint: (c) => `He stays, his morale −${refusedMorale(c)}`,
        apply: (c, d) => {
          const p = player(c, d);
          if (!p) return { text: 'He has already gone.', tone: 'neutral' };
          morale(p, -refusedMorale(c));
          return { text: `You tell ${d.buyerName} he is not for sale. ${p.lastName} is gutted and lets everyone know it.`, tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'nightclub',
    weight: 6,
    cooldown: 20,
    setup: (c) => {
      const p = pickPlayer(c, () => true, (x) => x.personality === 'Hothead' || x.personality === 'Ego');
      return p ? { playerId: p.id } : null;
    },
    title: (c, d) => `${fullName(c.s.players[d.playerId as number])} pictured in a nightclub`,
    body: (c, d) => `Photos of ${c.s.players[d.playerId as number].lastName} dancing on a table at 3am, two nights before a match, are all over social media.`,
    choices: [
      {
        label: 'Fine him',
        hint: () => 'His morale −15, board trust +2',
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, -15);
          board(c, 2);
          return { text: `${p?.lastName ?? 'The player'} is fined a week's wages. The board approves; he sulks.`, tone: 'neutral' };
        },
      },
      {
        label: 'Back him in public',
        hint: () => 'His morale +10, fans −3',
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, 10);
          fans(c, -3);
          return { text: `"Young men go out," you tell reporters. ${p?.lastName ?? 'The player'} is grateful; some fans are not impressed.`, tone: 'neutral' };
        },
      },
      {
        label: 'Have a quiet word',
        hint: () => 'His morale −3',
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, -3);
          return { text: 'A private chat. The story fades by the weekend.', tone: 'neutral' };
        },
      },
    ],
  },
  {
    key: 'pay_rise',
    weight: 6,
    cooldown: 20,
    setup: (c) => {
      const best = firstTeam(c.s)
        .filter((p) => p.contractYears >= 2 && p.wage < clubWageFor(c.s, p.rating) * 1.1)
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 4);
      if (!best.length) return null;
      const p = c.rng.pick(best);
      return { playerId: p.id, raise: roundNice(p.wage * 0.2) };
    },
    title: (c, d) => `${fullName(c.s.players[d.playerId as number])}'s agent wants a raise`,
    body: (c, d) => {
      const p = c.s.players[d.playerId as number];
      return `${p.lastName} is one of your best players and his agent says he is underpaid. He wants ${formatWage(c.s, d.raise as number)} more.`;
    },
    choices: [
      {
        label: 'Give him the raise',
        hint: (c, d) => `+${formatWage(c.s, d.raise as number)} wages, his morale +20`,
        apply: (c, d) => {
          const p = player(c, d);
          if (!p) return { text: 'He has already left the club.', tone: 'neutral' };
          p.wage += d.raise as number;
          morale(p, 20);
          return { text: `${p.lastName} is delighted and tells everyone what a great club this is.`, tone: 'good' };
        },
      },
      {
        label: 'Meet him halfway',
        hint: (c, d) => `+${formatWage(c.s, Math.round((d.raise as number) / 2))}, his morale +5`,
        apply: (c, d) => {
          const p = player(c, d);
          if (!p) return { text: 'He has already left the club.', tone: 'neutral' };
          p.wage += Math.round((d.raise as number) / 2);
          morale(p, 5);
          return { text: `${p.lastName} accepts half. Not thrilled, but he gets on with it.`, tone: 'neutral' };
        },
      },
      {
        label: 'Say no',
        hint: () => 'His morale −15',
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, -15);
          return { text: `The agent storms out. ${p?.lastName ?? 'The player'} is unhappy for now.`, tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'homesick',
    weight: 4,
    setup: (c) => {
      const p = pickPlayer(c, (x) => x.nationality !== c.s.nation);
      return p ? { playerId: p.id, cost: roundNice(c.unit * 0.5) } : null;
    },
    title: (c, d) => `${fullName(c.s.players[d.playerId as number])} is homesick`,
    body: (c, d) => `${c.s.players[d.playerId as number].lastName} is struggling to settle and misses his family. His form is starting to suffer.`,
    choices: [
      {
        label: 'Fly his family over',
        hint: (c, d) => `−${m(c, d.cost as number)}, his morale +20`,
        cost: (_c, d) => d.cost as number,
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, 20);
          return { text: `With his family around him, ${p?.lastName ?? 'he'} is smiling again in training.`, tone: 'good' };
        },
      },
      {
        label: 'Find him a mentor in the squad',
        hint: () => 'His morale +8',
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, 8);
          return { text: `A senior player takes ${p?.lastName ?? 'him'} under his wing. It helps a little.`, tone: 'neutral' };
        },
      },
      {
        label: 'Tell him to get on with it',
        hint: () => 'His morale −10',
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, -10);
          return { text: `${p?.lastName ?? 'He'} keeps his head down, but he is clearly not happy.`, tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'tapping_up',
    weight: 5,
    cooldown: 30,
    setup: (c) => {
      const star = firstTeam(c.s).sort((a, b) => b.rating - a.rating)[0];
      const higher = c.s.groups.filter((g) => g.tier < c.tier || g.tier === 1).flatMap((g) => g.clubIds).filter((id) => id !== c.club.id);
      if (!star || !higher.length) return null;
      return { playerId: star.id, clubId: c.rng.pick(higher), comp: roundNice(c.unit * 1.5) };
    },
    title: (c, d) => `${c.s.clubs[d.clubId as number].shortName} tapping up ${c.s.players[d.playerId as number].lastName}`,
    body: (c, d) =>
      `Reports say ${c.s.clubs[d.clubId as number].name} have been talking to ${fullName(c.s.players[d.playerId as number])} behind your back. His head may be turned.`,
    choices: [
      {
        label: 'Complain to the league',
        hint: () => 'Might win compensation',
        apply: (c, d) => {
          if (c.rng.chance(0.55)) {
            cash(c, d.comp as number);
            return { text: `The league agrees. ${c.s.clubs[d.clubId as number].shortName} pay you ${m(c, d.comp as number)} and promise to stay away.`, tone: 'good' };
          }
          board(c, -2);
          return { text: 'The league finds no proof and throws the complaint out. A bit embarrassing.', tone: 'bad' };
        },
      },
      {
        label: 'Talk to the player',
        hint: () => 'His morale +10',
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, 10);
          return { text: `You tell ${p?.lastName ?? 'him'} how important he is to your plans. He seems reassured.`, tone: 'good' };
        },
      },
      {
        label: 'Ignore it',
        hint: () => 'His morale −8',
        apply: (c, d) => {
          const p = player(c, d);
          if (p) morale(p, -8);
          return { text: `${p?.lastName ?? 'He'} wonders whether the club values him at all.`, tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'wonderkid',
    weight: 4,
    cooldown: 50,
    setup: (c) => ({ fee: roundNice(c.unit * 0.6) }),
    title: () => 'A local teenager impresses at a trial',
    body: () => 'A 15-year-old from a local school team ran rings round the academy in an open trial. Two other clubs are interested. His parents want a signing fee.',
    choices: [
      {
        label: 'Sign him for the academy',
        hint: (c, d) => `−${m(c, d.fee as number)}, a promising youngster`,
        cost: (_c, d) => d.fee as number,
        apply: (c) => {
          const base = TIER_QUALITY[c.tier] + NATIONS[c.s.nation].strength;
          const rating = Math.min(base - 6, 28 + c.club.academy * 1.8);
          const p = createPlayer(c.rng, { id: c.s.nextId++, clubId: c.club.id, nation: c.s.nation, position: c.rng.pick(SQUAD_TEMPLATE), age: 15, rating }, nameTaken(c.s, c.club.id));
          p.potential = Math.min(97, Math.max(p.rating + 15, base + c.rng.range(4, 16)));
          p.academy = true;
          p.seasonStartRating = p.rating;
          p.wage = Math.round(clubWageFor(c.s, p.rating) * 0.3);
          p.contractYears = 3;
          c.s.players[p.id] = p;
          return { text: `${fullName(p)} (${p.positions[0]}) joins the academy. The coaches think he could be special. See him under Squad → Academy.`, tone: 'good' };
        },
      },
      {
        label: 'Let him go',
        hint: () => 'Nothing changes',
        apply: () => ({ text: 'He signs for a rival academy. Time will tell.', tone: 'neutral' }),
      },
    ],
  },

  // ----- the manager -----
  {
    key: 'coaching_course',
    weight: 5,
    cooldown: 60,
    setup: (c) => (c.manager.name.endsWith('(caretaker)') ? null : {}),
    title: (c) => `${c.manager.name} wants to take a coaching course`,
    body: (c) => `${c.manager.name} asks the club to pay for an elite coaching licence course. It means a few days away, but they would come back sharper.`,
    choices: [
      {
        label: 'Pay for the course',
        hint: (c) => `−${m(c, c.unit)}, manager quality +2, relationship +6`,
        cost: (c) => c.unit,
        apply: (c) => {
          c.manager.quality = Math.min(99, c.manager.quality + 2);
          adjustRelation(c.s, 6);
          return { text: `${c.manager.name} passes with flying colours and comes back full of new ideas.`, tone: 'good' };
        },
      },
      {
        label: 'Not this year',
        hint: () => 'Relationship −5',
        apply: (c) => {
          adjustRelation(c.s, -5);
          return { text: `${c.manager.name} accepts it, but feels the club does not invest in them.`, tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'manager_press',
    weight: 5,
    cooldown: 30,
    setup: (c) => (c.manager.name.endsWith('(caretaker)') ? null : {}),
    title: (c) => `${c.manager.name} criticises the board on TV`,
    body: (c) => `In a post-match interview ${c.manager.name} said the board "does not understand football". The reporters want your response.`,
    choices: [
      {
        label: 'Back the manager',
        hint: () => 'Relationship +8, board trust −4',
        apply: (c) => {
          adjustRelation(c.s, 8);
          board(c, -4);
          return { text: 'You say the manager has your full support. The dressing room loves it; the directors less so.', tone: 'neutral' };
        },
      },
      {
        label: 'Fine the manager',
        hint: () => 'Relationship −12, board trust +4',
        apply: (c) => {
          adjustRelation(c.s, -12);
          board(c, 4);
          return { text: `${c.manager.name} is fined and told to keep club business private. The board nods approvingly.`, tone: 'neutral' };
        },
      },
      {
        label: 'Say nothing',
        hint: () => 'Relationship −2',
        apply: (c) => {
          adjustRelation(c.s, -2);
          return { text: '"No comment." The story dies down within a few days.', tone: 'neutral' };
        },
      },
    ],
  },
  {
    key: 'sports_science',
    weight: 4,
    cooldown: 50,
    setup: (c) => (c.manager.name.endsWith('(caretaker)') ? null : { cost: roundNice(c.unit * 1.2) }),
    title: () => 'The manager wants sports science kit',
    body: (c) => `${c.manager.name} wants GPS vests, recovery pools and a sleep coach. "Every top club has them."`,
    choices: [
      {
        label: 'Buy the kit',
        hint: (c, d) => `−${m(c, d.cost as number)}, squad fitness +15, relationship +4`,
        cost: (_c, d) => d.cost as number,
        apply: (c) => {
          for (const p of firstTeam(c.s)) p.fitness = clamp(p.fitness + 15, 0, 100);
          adjustRelation(c.s, 4);
          return { text: 'The players are fresher than ever, and the manager is pleased.', tone: 'good' };
        },
      },
      {
        label: 'Old-school training is fine',
        hint: () => 'Relationship −4',
        apply: (c) => {
          adjustRelation(c.s, -4);
          return { text: `${c.manager.name} mutters something about dinosaurs.`, tone: 'bad' };
        },
      },
    ],
  },

  // ----- sponsors -----
  {
    key: 'sponsor_scandal',
    weight: 4,
    cooldown: 60,
    setup: (c) => {
      const deals = c.s.sponsors.filter((x) => x.slot !== 'Kit supplier');
      if (!deals.length) return null;
      const deal = c.rng.pick(deals);
      return { dealId: deal.id, company: deal.company, slot: deal.slot };
    },
    title: (_c, d) => `${d.company} caught in a scandal`,
    body: (_c, d) => `Your ${String(d.slot).toLowerCase()} sponsor ${d.company} is all over the news for dodgy dealings. Fans are asking whether the club should keep their name.`,
    choices: [
      {
        label: 'Stand by them',
        hint: () => 'Keep the money, fans −6',
        apply: (c, d) => {
          fans(c, -6);
          return { text: `You keep ${d.company}. The money keeps coming, but some fans tape over the logo.`, tone: 'bad' };
        },
      },
      {
        label: 'Cut ties',
        hint: () => 'Lose the deal, fans +4, board trust +2',
        apply: (c, d) => {
          c.s.sponsors = c.s.sponsors.filter((x) => x.id !== d.dealId);
          if (d.slot === 'Stadium name') c.s.stadium.name = `${c.club.town} Park`;
          fans(c, 4);
          board(c, 2);
          return { text: `The deal with ${d.company} is torn up. New sponsors will make offers in the Club tab.`, tone: 'good' };
        },
      },
    ],
  },
  {
    key: 'sponsor_advert',
    weight: 5,
    setup: (c) => ({ company: c.s.sponsors[0]?.company ?? 'A local car dealer', fee: roundNice(c.unit * 1.2) }),
    title: () => 'A sponsor wants a cheesy advert',
    body: (c, d) => `${d.company} want three of your players dancing in a TV advert. They will pay ${m(c, d.fee as number)}. It could be charming, or very embarrassing.`,
    choices: [
      {
        label: 'Do the advert',
        hint: (c, d) => `+${m(c, d.fee as number)}, fans might love or hate it`,
        apply: (c, d) => {
          cash(c, d.fee as number);
          if (c.rng.chance(0.55)) {
            fans(c, 4);
            effect(c, 'merch', 1.15, 4, 'Advert went viral');
            return { text: 'The advert goes viral for the right reasons. Fans are singing the jingle on the terraces.', tone: 'good' };
          }
          fans(c, -3);
          return { text: 'The advert is cringeworthy. Rival fans will not let it go.', tone: 'neutral' };
        },
      },
      {
        label: 'Politely decline',
        hint: () => 'Nothing changes',
        apply: () => ({ text: 'The sponsor finds some actors instead.', tone: 'neutral' }),
      },
    ],
  },

  // ----- fans -----
  {
    key: 'kit_vote',
    weight: 4,
    cooldown: 60,
    setup: (c) => ({ fee: roundNice(c.unit) }),
    title: () => 'Fans want to design the third kit',
    body: () => 'The supporters\' trust has started a petition: let the fans vote on next season\'s third kit. The kit supplier would rather use its own design and pay for the privilege.',
    choices: [
      {
        label: 'Let the fans vote',
        hint: () => 'Fans +5, shirt sales +20% for 6 weeks',
        apply: (c) => {
          fans(c, 5);
          effect(c, 'merch', 1.2, 6, 'Fan-designed kit');
          return { text: 'Thousands vote. The winning design is loud, proud and flying off the shelves.', tone: 'good' };
        },
      },
      {
        label: 'Use the supplier\'s design',
        hint: (c, d) => `+${m(c, d.fee as number)}, fans −2`,
        apply: (c, d) => {
          cash(c, d.fee as number);
          fans(c, -2);
          return { text: 'The supplier pays up. Fans call the new kit "a corporate pyjama".', tone: 'neutral' };
        },
      },
    ],
  },
  {
    key: 'ticket_protest',
    weight: 6,
    cooldown: 20,
    setup: (c) => (c.club.finances.ticketPrice > defaultTicketPrice(c.tier) * (0.75 + c.club.reputation / 200) * 1.15 ? {} : null),
    title: () => 'Fans protest ticket prices',
    body: (c) => `Supporters hold up "${m(c, c.club.finances.ticketPrice)} is a joke" banners and plan a walkout in the 60th minute of the next home match.`,
    choices: [
      {
        label: 'Cut prices to the usual level',
        hint: (c) => `Ticket price ${m(c, defaultTicketPrice(c.tier))}, fans +6`,
        apply: (c) => {
          c.club.finances.ticketPrice = defaultTicketPrice(c.tier);
          fans(c, 6);
          return { text: 'Prices come down and the banners come down with them.', tone: 'good' };
        },
      },
      {
        label: 'Hold firm',
        hint: () => 'Fans −5, board trust +1',
        apply: (c) => {
          fans(c, -5);
          board(c, 1);
          return { text: 'The walkout goes ahead. The board likes the income, but the atmosphere is flat.', tone: 'bad' };
        },
      },
    ],
  },
  {
    key: 'away_coach',
    weight: 5,
    setup: (c) => ({ cost: roundNice(c.unit * 0.3) }),
    title: () => 'Away fans stranded',
    body: () => 'The supporters\' coach broke down on the motorway on the way back from an away game. Fans are stuck at a service station.',
    choices: [
      {
        label: 'Send a replacement coach',
        hint: (c, d) => `−${m(c, d.cost as number)}, fans +5`,
        cost: (_c, d) => d.cost as number,
        apply: (c) => {
          fans(c, 5);
          return { text: 'The club sends a coach and pizzas. The story spreads and fans love it.', tone: 'good' };
        },
      },
      {
        label: 'Not the club\'s problem',
        hint: () => 'Fans −4',
        apply: (c) => {
          fans(c, -4);
          return { text: 'The fans get home at 5am, and they remember who did not help.', tone: 'bad' };
        },
      },
    ],
  },

  // ----- news: things that just happen -----
  {
    key: 'tax_refund',
    weight: 4,
    setup: (c) => ({ amount: roundNice(c.unit * c.rng.range(0.8, 1.6)) }),
    title: () => 'Tax refund',
    body: () => '',
    news: (c, d) => {
      cash(c, d.amount as number);
      return { text: `The accountants found an old overpayment. ${m(c, d.amount as number)} comes back to the club.`, tone: 'good' };
    },
  },
  {
    key: 'crowdfund',
    weight: 3,
    setup: (c) => (c.club.fanMood >= 50 ? { amount: roundNice(c.unit * c.rng.range(0.5, 1)) } : null),
    title: () => 'Fans raise money for the club',
    body: () => '',
    news: (c, d) => {
      cash(c, d.amount as number);
      fans(c, 2);
      return { text: `The supporters' trust held a sponsored walk and handed over ${m(c, d.amount as number)}.`, tone: 'good' };
    },
  },
  {
    key: 'viral_goal',
    weight: 4,
    setup: (c) => {
      const p = pickPlayer(c, (x) => x.positions[0] !== 'GK');
      return p ? { playerId: p.id } : null;
    },
    title: (c, d) => `${c.s.players[d.playerId as number].lastName}'s training goal goes viral`,
    body: () => '',
    news: (c, d) => {
      const p = player(c, d);
      if (p) morale(p, 8);
      effect(c, 'merch', 1.25, 4, 'Viral goal');
      c.club.fanbase = Math.round(c.club.fanbase * 1.01);
      return { text: `A bicycle kick in training has millions of views. Shirt sales are up ${pct(1.25)} for a month.`, tone: 'good' };
    },
  },
  {
    key: 'celebrity_fan',
    weight: 3,
    cooldown: 60,
    setup: (c) => ({ who: c.rng.pick(CELEBS) }),
    title: () => 'Celebrity fan spotted',
    body: () => '',
    news: (c, d) => {
      effect(c, 'demand', 1.12, 4, 'Celebrity fan');
      effect(c, 'merch', 1.2, 4, 'Celebrity fan');
      return { text: `${String(d.who)[0].toUpperCase()}${String(d.who).slice(1)} was photographed wearing your shirt. Ticket demand and shirt sales are up for a few weeks.`, tone: 'good' };
    },
  },
  {
    key: 'hospital_visit',
    weight: 3,
    setup: (c) => {
      const p = pickPlayer(c);
      return p ? { playerId: p.id } : null;
    },
    title: (c, d) => `${c.s.players[d.playerId as number].lastName} visits the children's hospital`,
    body: () => '',
    news: (c, d) => {
      const p = player(c, d);
      if (p) morale(p, 6);
      fans(c, 3);
      return { text: 'He spent an afternoon signing shirts on the wards. The town is proud of him.', tone: 'good' };
    },
  },
  {
    key: 'paper_backs_club',
    weight: 4,
    setup: (c) => (c.club.fanMood < 45 ? {} : null),
    title: () => 'Local paper rallies the fans',
    body: () => '',
    news: (c) => {
      fans(c, 5);
      return { text: '"Stick with them": a front page asks the town to get behind the team. It works a little.', tone: 'good' };
    },
  },
  {
    key: 'derby_buzz',
    weight: 3,
    title: () => 'The town is buzzing',
    body: () => '',
    news: (c) => {
      effect(c, 'demand', 1.15, 3, 'Town buzz');
      return { text: 'A busy week of school visits and a mural on the high street. Ticket demand is up for the next few weeks.', tone: 'good' };
    },
  },
  {
    key: 'shop_burglary',
    weight: 3,
    setup: (c) => (c.s.stadium.shop > 0 ? { cost: roundNice(c.unit * 0.3) } : null),
    title: () => 'Club shop burgled',
    body: () => '',
    news: (c, d) => {
      cash(c, -(d.cost as number));
      return { text: `Thieves took a van-load of shirts. Insurance covers most of it; the club pays ${m(c, d.cost as number)}.`, tone: 'bad' };
    },
  },
  {
    key: 'flu',
    weight: 3,
    title: () => 'Flu in the dressing room',
    body: () => '',
    news: (c) => {
      const hit = c.rng.shuffle(firstTeam(c.s)).slice(0, 4);
      for (const p of hit) p.fitness = clamp(p.fitness - 25, 30, 100);
      return { text: `${hit.map((p) => p.lastName).join(', ')} are feeling rough and short of fitness this week.`, tone: 'bad' };
    },
  },
  {
    key: 'boards_ad',
    weight: 3,
    setup: (c) => ({ amount: roundNice(c.unit * 0.6) }),
    title: () => 'Extra advertising sold',
    body: () => '',
    news: (c, d) => {
      cash(c, d.amount as number);
      return { text: `A local business paid ${m(c, d.amount as number)} for a one-off banner at the next home match.`, tone: 'good' };
    },
  },
];

/**
 * Not random: raised when the cup draw gives the player a home tie against a
 * club with more fans than the player's ground holds.
 */
const CUP_MOVE: EventDef = {
  key: 'cup_big_stadium',
  weight: 0,
  cooldown: 0,
  setup: (c) => {
    const o = bigStadiumOffer(c.s);
    if (!o) return null;
    return { tieId: o.tie.id, opponent: o.opponent.name, oppShort: o.opponent.shortName, round: o.round.name, week: o.week + 1, estimate: o.estimate, fans: o.opponent.fanbase };
  },
  title: (_c, d) => `Play ${d.oppShort} at their ground?`,
  body: (c, d) =>
    `The cup draw gives you a home tie against ${d.opponent} in the ${d.round} (week ${d.week}). They have ${(d.fans as number).toLocaleString('en-GB')} fans and your ground holds only ${c.club.stadiumCapacity.toLocaleString('en-GB')}. They offer to play it at their ground instead and split the gate 50/50.`,
  choices: [
    {
      label: 'Play at their ground',
      hint: (c, d) => `About +${m(c, d.estimate as number)} from half the gate, no home advantage`,
      apply: (c, d) => {
        const tie = currentCupTie(c.s, d.tieId as number);
        if (!tie || !moveTieToBigStadium(c.s, tie.id)) return { text: 'The tie has already been played, so nothing changes.', tone: 'neutral' };
        return { text: `The tie moves to ${d.oppShort}'s ground. You give up home advantage, but half the gate comes your way after the match, in one payment.`, tone: 'good' };
      },
    },
    {
      label: 'Keep the home tie',
      hint: () => 'Home advantage and your usual gate',
      apply: (_c, d) => {
        return { text: `The tie stays at home: ${d.oppShort} have to come to you.`, tone: 'neutral' };
      },
    },
  ],
};

const BY_KEY = new Map([...DEFS, CUP_MOVE].map((d) => [d.key, d]));

export const CHOICE_EVENT_KEYS = DEFS.filter((d) => d.choices).map((d) => d.key);
export const NEWS_EVENT_KEYS = DEFS.filter((d) => d.news).map((d) => d.key);

// ---------- running events ----------

function addNews(state: GameState, title: string, body: string, tone: Tone): void {
  state.news.unshift({ id: state.nextId++, week: state.week, season: state.season, title, body, tone });
  state.news = state.news.slice(0, 60);
}

function available(c: Ctx, kind: 'choice' | 'news'): { def: EventDef; data: Data }[] {
  const ev = eventsOf(c.s);
  const now = eventWeek(c.s);
  const out: { def: EventDef; data: Data }[] = [];
  for (const def of DEFS) {
    if (kind === 'choice' ? !def.choices : !def.news) continue;
    if (def.weight <= 0) continue;
    const last = ev.lastSeen[def.key];
    if (last !== undefined && now - last < (def.cooldown ?? EVENTS.defaultCooldown)) continue;
    const data = def.setup ? def.setup(c) : {};
    if (data) out.push({ def, data });
  }
  return out;
}

/** Builds a choice event as the player will see it. */
export function buildEvent(state: GameState, rng: Rng, key: string): PendingEvent | null {
  const def = BY_KEY.get(key);
  if (!def?.choices) return null;
  const c = ctxFor(state, rng);
  const data = def.setup ? def.setup(c) : {};
  if (!data) return null;
  return makePending(c, def, data);
}

function makePending(c: Ctx, def: EventDef, data: Data): PendingEvent {
  const choices: EventChoice[] = def.choices!.map((ch) => {
    const cost = ch.cost ? Math.round(ch.cost(c, data)) : undefined;
    return { label: ch.label, hint: ch.hint(c, data), ...(cost ? { cost } : {}) };
  });
  return { id: c.s.nextId++, key: def.key, title: def.title(c, data), body: def.body(c, data), choices, data, season: c.s.season, week: c.s.week };
}

/** Weekly: effects wear off, then maybe something happens. */
export function eventsWeek(state: GameState, rng: Rng): void {
  const ev = eventsOf(state);
  for (const e of ev.effects) e.weeksLeft--;
  ev.effects = ev.effects.filter((e) => e.weeksLeft > 0);
  if (state.phase !== 'season' || state.week < 1 || state.resignRequest || state.career) return;
  const c = ctxFor(state, rng);
  const now = eventWeek(state);

  // A home cup tie against a club too big for our ground: offered as soon as
  // the draw is made, whatever else is going on.
  if (!ev.pending) {
    const data = CUP_MOVE.setup!(c);
    if (data) {
      const tie = currentCupTie(state, data.tieId as number);
      if (tie) tie.moveOffered = true;
      ev.pending = makePending(c, CUP_MOVE, data);
      ev.lastSeen[CUP_MOVE.key] = now;
      return;
    }
  }

  // The dressing room raises its own events: transfer requests from very
  // unhappy players, and now and then a feud.
  if (!ev.pending && now - ev.lastChoiceAt >= EVENTS.minChoiceGap) {
    // Less loyal squads (harder difficulty) hand in requests sooner.
    const requestChance = Math.min(0.9, EVENTS.requestChance / difficultyOf(state).loyalty);
    for (const [key, chance] of [['transfer_request', requestChance], ['feud', EVENTS.feudChance]] as const) {
      if (!rng.chance(chance)) continue;
      const def = BY_KEY.get(key)!;
      const last = ev.lastSeen[key];
      if (last !== undefined && now - last < (def.cooldown ?? EVENTS.defaultCooldown)) continue;
      const data = def.setup!(c);
      if (!data) continue;
      ev.pending = makePending(c, def, data);
      ev.lastSeen[key] = now;
      ev.lastChoiceAt = now;
      return;
    }
  }

  if (!ev.pending && now - ev.lastChoiceAt >= EVENTS.minChoiceGap && rng.chance(EVENTS.choiceChance)) {
    const options = available(c, 'choice');
    if (options.length) {
      const pick = rng.weighted(options, options.map((o) => o.def.weight));
      ev.pending = makePending(c, pick.def, pick.data);
      ev.lastSeen[pick.def.key] = now;
      ev.lastChoiceAt = now;
      return;
    }
  }
  if (rng.chance(EVENTS.newsChance)) {
    const options = available(c, 'news');
    if (!options.length) return;
    const pick = rng.weighted(options, options.map((o) => o.def.weight));
    const title = pick.def.title(c, pick.data);
    const out = pick.def.news!(c, pick.data);
    ev.lastSeen[pick.def.key] = now;
    addNews(state, title, out.text, out.tone);
  }
}

/** Chance that a player pushes for the move after you turn down this bid. */
export function bigMoveChance(state: GameState, bid: IncomingBid): number {
  const p = state.players[bid.playerId];
  if (!p || p.listed || p.loan || p.clubId !== state.playerClubId || !isBigMove(state, bid)) return 0;
  const d = difficultyOf(state);
  return Math.min(0.9, (EVENTS.bigMoveChance[p.personality] ?? 0.2) * d.ambition / d.loyalty);
}

/**
 * Turn down a bid. When it came from a bigger club, the player may push for
 * the move: the buyer comes back with 20% more and the chairman has to decide
 * again. Returns the message for the transfers screen.
 */
export function rejectIncomingBid(state: GameState, bidId: number): string {
  const bid = state.incomingBids.find((b) => b.id === bidId);
  if (!bid) return 'That bid has gone.';
  const ev = eventsOf(state);
  const rng = new Rng(state.rngState);
  const push = !ev.pending && windowOpen(state) && rng.chance(bigMoveChance(state, bid));
  state.rngState = rng.state;
  rejectBid(state, bidId, !push);
  if (!push) return `You turned down ${bid.fromName}.`;
  const def = BY_KEY.get('big_move')!;
  const data = { playerId: bid.playerId, buyerId: bid.fromClub, buyerName: bid.fromName, fee: roundNice(bid.fee * EVENTS.bigMoveRaise) };
  ev.pending = makePending(ctxFor(state, rng), def, data);
  ev.lastSeen[def.key] = eventWeek(state);
  return `You turned down ${bid.fromName}, but ${state.players[bid.playerId].lastName} wants the move.`;
}

/** The chairman answers the pending event. Returns what happened, for the screen. */
export function answerEvent(state: GameState, choiceIndex: number): { title: string; text: string; tone: Tone } | null {
  const ev = eventsOf(state);
  const pending = ev.pending;
  if (!pending) return null;
  ev.pending = null;
  const def = BY_KEY.get(pending.key);
  const choice = def?.choices?.[choiceIndex];
  const shown = pending.choices[choiceIndex];
  if (!def || !choice || !shown) return null;
  const rng = new Rng(state.rngState);
  const c = ctxFor(state, rng);
  if (shown.cost) cash(c, -shown.cost);
  const out = choice.apply(c, pending.data);
  state.rngState = rng.state;
  addNews(state, pending.title, `${shown.label}. ${out.text}`, out.tone);
  return { title: pending.title, text: out.text, tone: out.tone };
}

/** Combined multiplier of the active effects of one kind. */
export function effectMultiplier(state: GameState, kind: ClubEffect['kind']): number {
  const effects = state.events?.effects ?? [];
  return effects.filter((e) => e.kind === kind).reduce((mult, e) => mult * e.mult, 1);
}

export function effectLabel(e: ClubEffect): string {
  return `${e.label}: ${e.kind === 'demand' ? 'ticket demand' : 'shirt sales'} ${pct(e.mult)}, ${e.weeksLeft} week${e.weeksLeft === 1 ? '' : 's'} left`;
}
