import { dressingRoomOf } from './dressingRoom';
import { stadiumCapacity, stadiumFor } from './stadium';
import { DIFFICULTY, FACILITY_SLIDERS, managerWageFor, NATION_DIFFICULTY, SETUP, TIER_QUALITY, TIER_SPREAD } from './config';
import { TYPICAL_FANBASE } from './finance';
import { NATIONS, groupLabel, nationStars } from './nations';
import { shortName, uniqueClubName } from './names';
import { NAMES_VERSION } from './nameMigration';
import { realClubs, type RealClub } from './realClubs';
import { worldNames } from './nameRegistry';
import { fullNameOf, generateName } from './personNames';
import { createSquad } from './players';
import { FORMATION_IDS } from './positions';
import { Rng } from './rng';
import { assignScout, topUpPools } from './scouting';
import { startRecord } from './career';
import { createStaff, refreshStaffMarket } from './staff';
import type {
  Badge, Club, Difficulty, GameState, Kit, LeagueGroup, Manager, ManagerStyle, NationId, Personality, Player, SetupSliders,
} from './types';

export const KIT_COLOURS = [
  '#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#1d3557', '#457b9d', '#6a4c93', '#2b9348',
  '#111111', '#ffffff', '#e5383b', '#0077b6', '#ffd60a', '#8d0801', '#9b5de5', '#00b4d8',
  '#7a1e2b', '#6cabdd', '#0b1f4b', '#d4af37', '#8c8c8c', '#f5b5c8', '#00573f', '#5bc2e7',
];

export const BADGE_SHAPES: Badge['shape'][] = ['shield', 'circle', 'diamond', 'square', 'heater', 'roundel', 'french', 'oval', 'pennant'];
export const BADGE_PATTERNS: NonNullable<Badge['pattern']>[] = ['plain', 'stripes', 'hoops', 'halves', 'sash', 'quarters', 'cross', 'band', 'chevron'];
export const BADGE_ICONS = ['★', '♜', '⚑', '✦', '♞', '⚓', '☀', '♛', '⬢', '✚', '⚡', '❖', '⚒', '⚔', '⚜', '♣', '♥', '☾', '♆', '⚙', '❀'];

export const PRESETS: Record<string, SetupSliders> = {
  Balanced: { cash: 5, squad: 5, stadium: 5, training: 5, academy: 5, fanbase: 5, sponsors: 5 },
  'Old Giant Fallen': { cash: 2, squad: 4, stadium: 9, training: 4, academy: 3, fanbase: 10, sponsors: 5 },
  'Rich Upstart': { cash: 10, squad: 6, stadium: 2, training: 4, academy: 2, fanbase: 2, sponsors: 8 },
  'Youth Factory': { cash: 3, squad: 3, stadium: 3, training: 8, academy: 10, fanbase: 3, sponsors: 3 },
};

export const SLIDER_LABELS: Record<keyof SetupSliders, string> = {
  cash: 'Starting cash',
  squad: 'Squad quality',
  stadium: 'Stadium',
  training: 'Training ground',
  academy: 'Academy',
  fanbase: 'Fanbase',
  sponsors: 'Sponsor strength',
};

export function sliderTotal(s: SetupSliders): number {
  return Object.values(s).reduce((a, b) => a + b, 0);
}

/** Most points one slider can take at this difficulty (facilities are capped lower). */
export function sliderMaxFor(key: keyof SetupSliders, difficulty: Difficulty): number {
  if ((FACILITY_SLIDERS as readonly string[]).includes(key)) {
    const d = DIFFICULTY[difficulty];
    return d.facilityMax - d.facilityStart;
  }
  return SETUP.sliderMax;
}

/** Most points the sliders can take in total at this difficulty. */
function capacity(difficulty: Difficulty): number {
  return (Object.keys(SLIDER_LABELS) as (keyof SetupSliders)[]).reduce((a, k) => a + sliderMaxFor(k, difficulty), 0);
}

/** Scale a preset so it spends exactly the difficulty's budget. */
export function fitToBudget(s: SetupSliders, difficulty: Difficulty): SetupSliders {
  const budget = Math.min(SETUP.budget[difficulty], capacity(difficulty));
  const keys = Object.keys(s) as (keyof SetupSliders)[];
  const total = Math.max(1, sliderTotal(s));
  const out = { ...s };
  for (const k of keys) out[k] = Math.min(sliderMaxFor(k, difficulty), Math.floor((s[k] * budget) / total));
  let left = budget - sliderTotal(out);
  const order = [...keys].sort((a, b) => s[b] - s[a]);
  let i = 0;
  while (left > 0 && i < 200) {
    const k = order[i % order.length];
    if (out[k] < sliderMaxFor(k, difficulty)) {
      out[k]++;
      left--;
    }
    i++;
  }
  return out;
}

export function randomSliders(rng: Rng, difficulty: Difficulty): SetupSliders {
  const s: SetupSliders = { cash: 0, squad: 0, stadium: 0, training: 0, academy: 0, fanbase: 0, sponsors: 0 };
  const keys = Object.keys(s) as (keyof SetupSliders)[];
  let left = Math.min(SETUP.budget[difficulty], capacity(difficulty));
  while (left > 0) {
    const k = rng.pick(keys);
    if (s[k] < sliderMaxFor(k, difficulty)) {
      s[k]++;
      left--;
    }
  }
  return s;
}

export interface NewGameOptions {
  seed: number;
  slot: number;
  nation: NationId;
  clubName: string;
  town: string;
  kit: Kit;
  /** Saves and tests from before away kits leave it out; one is made from the home kit. */
  awayKit?: Kit;
  badge: Badge;
  chairmanName: string;
  difficulty: Difficulty;
  sliders: SetupSliders;
}

const STYLES: ManagerStyle[] = ['Attacking', 'Defensive', 'Possession', 'Counter', 'Youth developer'];
const PERSONALITIES: Personality[] = ['Team player', 'Leader', 'Ego', 'Mercenary', 'Loyal', 'Hothead'];

/** `world` holds names already in use, to keep the new manager's name unique. */
export function createManager(rng: Rng, id: number, nation: NationId, quality: number, world?: Set<string>): Manager {
  const n = generateName(rng, nation, { taken: { world } });
  const q = Math.max(15, Math.min(95, quality));
  return {
    id,
    name: fullNameOf(n),
    age: rng.int(36, 64),
    quality: q,
    style: rng.pick(STYLES),
    formation: rng.pick(FORMATION_IDS),
    personality: rng.pick(PERSONALITIES),
    wage: managerWageFor(q),
    ambition: rng.int(1, 5),
    contractYears: rng.int(1, 3),
  };
}

/** The club's away kit, or one made from its home colours for clubs that have none. */
export function awayKitOf(club: Pick<Club, 'kit' | 'awayKit'>): Kit {
  return club.awayKit ?? { primary: club.kit.secondary, secondary: club.kit.primary, pattern: 'plain' };
}

/** Most made-up clubs play in plain shirts; some get stripes, hoops or another design. */
const RANDOM_KIT_DESIGNS: Kit['pattern'][] = ['plain', 'plain', 'plain', 'plain', 'plain', 'stripes', 'hoops', 'halves', 'sleeves', 'sash', 'band', 'pinstripes'];

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function kitsClash(a: Kit, b: Kit): boolean {
  const [r1, g1, b1] = rgb(a.primary);
  const [r2, g2, b2] = rgb(b.primary);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2) < 120;
}

/** What each side wears: the visitors change to their away kit when the shirts would clash. */
export function matchKits(home: Pick<Club, 'kit' | 'awayKit'>, away: Pick<Club, 'kit' | 'awayKit'>): [Kit, Kit] {
  if (!kitsClash(home.kit, away.kit)) return [home.kit, away.kit];
  const change = awayKitOf(away);
  return [home.kit, kitsClash(home.kit, change) ? { ...change, primary: kitsClash(home.kit, { primary: '#ffffff', secondary: '' }) ? '#111111' : '#ffffff' } : change];
}

function randomKit(rng: Rng): Kit {
  const primary = rng.pick(KIT_COLOURS);
  let secondary = rng.pick(KIT_COLOURS);
  while (secondary === primary) secondary = rng.pick(KIT_COLOURS);
  return { primary, secondary, pattern: rng.pick(RANDOM_KIT_DESIGNS) };
}

export function emptyFinances(balance: number, ticketPrice: number): Club['finances'] {
  return { balance, ticketPrice, season: {}, lastWeek: {}, history: [] };
}

/** Generate the chosen nation's 5 tiers of fictional clubs, with squads and managers. */
export function createWorld(opts: NewGameOptions): GameState {
  const rng = new Rng(opts.seed);
  let nextId = 1;
  const newId = () => nextId++;
  const nation = NATIONS[opts.nation];
  const stars = nationStars(opts.nation);
  const clubs: Record<number, Club> = {};
  const players: Record<number, Player> = {};
  const managers: Record<number, Manager> = {};
  const groups: LeagueGroup[] = [];
  const usedNames = new Set<string>([opts.clubName]);
  const people = new Set<string>([opts.chairmanName]);
  // Look-alikes of the nation's real clubs fill the divisions from the top down,
  // in their real order of size; the rest of the pyramid is made up.
  const real = realClubs(opts.nation).filter((c) => c.name !== opts.clubName);
  for (const c of real) usedNames.add(c.name);
  let realNext = 0;

  for (const rule of nation.tiers) {
    const slots = rule.groupNames.length * rule.size - (rule.tier === 5 ? 1 : 0);
    const taken = real.slice(realNext, realNext + slots);
    realNext += taken.length;
    // rank 0 is the biggest club of the tier, 1 the smallest; spread at random over the tier's groups.
    const tierPool: ({ club: RealClub; rank: number } | null)[] = rng.shuffle([
      ...taken.map((club, i) => ({ club, rank: taken.length > 1 ? i / (taken.length - 1) : 0.5 })),
      ...Array<null>(slots - taken.length).fill(null),
    ]);
    rule.groupNames.forEach((_, gi) => {
      const group: LeagueGroup = {
        id: `${opts.nation}-${rule.tier}-${gi}`,
        name: groupLabel(rule, gi),
        tier: rule.tier,
        clubIds: [],
        fixtures: [],
      };
      for (let c = 0; c < rule.size; c++) {
        const isPlayer = rule.tier === 5 && gi === 0 && c === 0;
        const id = newId();
        const look = isPlayer ? null : tierPool.pop() ?? null;
        const named = isPlayer ? { name: opts.clubName, town: opts.town } : look ? look.club : uniqueClubName(rng, opts.nation, usedNames);
        // The bigger real clubs start a little stronger and better supported than the rest of their tier.
        const stature = look ? 0.5 - look.rank : 0;
        const quality = TIER_QUALITY[rule.tier] + nation.strength + stature * TIER_SPREAD * 0.6 + rng.normal() * TIER_SPREAD * 0.6 * NATION_DIFFICULTY.spread[stars];
        const fanbase = Math.round(TYPICAL_FANBASE[rule.tier] * rng.range(0.55, 1.7) * (1 + stature * 0.8));
        const reputation = Math.round(Math.max(5, Math.min(95, [0, 80, 62, 47, 35, 24][rule.tier] + (quality - TIER_QUALITY[rule.tier]) * 1.5 + rng.normal() * 3)));
        const managerId = newId();
        managers[managerId] = createManager(rng, managerId, opts.nation, quality + rng.normal() * 6, people);

        const club: Club = {
          id,
          name: named.name,
          shortName: look ? look.club.short : shortName(named.name, named.town),
          town: named.town,
          kit: isPlayer ? opts.kit : look ? { ...look.club.kit } : randomKit(rng),
          awayKit: isPlayer ? opts.awayKit : look ? { ...look.club.away } : undefined,
          badge: isPlayer
            ? opts.badge
            : look
              ? structuredClone(look.club.badge)
              : { shape: rng.pick(BADGE_SHAPES), icon: rng.pick(BADGE_ICONS) },
          reputation,
          fanbase,
          fanMood: 60,
          stadiumCapacity: Math.round(fanbase * rng.range(1.1, 1.9) / 100) * 100,
          managerId,
          isPlayer,
          finances: emptyFinances(0, [0, 48, 30, 22, 15, 10][rule.tier]),
          sponsorStrength: 5,
          trainingGround: Math.max(1, Math.min(10, Math.round(6 - rule.tier + rng.range(0, 3)))),
          academy: Math.max(1, Math.min(10, Math.round(6 - rule.tier + rng.range(0, 3)))),
          history: [],
        };

        let squadQuality = quality;
        if (isPlayer) {
          const s = opts.sliders;
          // A hard nation starts you behind the fifth tier's average, a gentle one a little ahead.
          const level = TIER_QUALITY[5] + nation.strength + NATION_DIFFICULTY.startGap[stars];
          squadQuality = level + (s.squad - 5) * 1.3;
          club.finances.balance = 40_000 + s.cash * 45_000;
          club.stadiumCapacity = 1000 + s.stadium * 450;
          club.fanbase = 500 + s.fanbase * 280;
          club.sponsorStrength = s.sponsors;
          // Facilities start low on every difficulty: setup points buy a few levels on top.
          const diff = DIFFICULTY[opts.difficulty];
          club.trainingGround = diff.facilityStart + Math.min(s.training, diff.facilityMax - diff.facilityStart);
          club.academy = diff.facilityStart + Math.min(s.academy, diff.facilityMax - diff.facilityStart);
          club.reputation = 18 + Math.round((s.fanbase + s.stadium) / 2);
          managers[managerId] = createManager(rng, managerId, opts.nation, level + rng.normal() * 3, people);
        }

        const squad = createSquad(rng, newId, id, opts.nation, squadQuality, people);
        for (const p of squad) {
          // Your own players are paid at the difficulty's wage level.
          if (isPlayer) p.wage = Math.round(p.wage * DIFFICULTY[opts.difficulty].wage);
          players[p.id] = p;
        }
        clubs[id] = club;
        group.clubIds.push(id);
      }
      groups.push(group);
    });
  }

  const playerClub = Object.values(clubs).find((c) => c.isPlayer)!;

  const state: GameState = {
    version: 1,
    namesVersion: NAMES_VERSION,
    slot: opts.slot,
    savedAt: Date.now(),
    rngState: rng.state,
    nation: opts.nation,
    chairmanName: opts.chairmanName,
    difficulty: opts.difficulty,
    playerClubId: playerClub.id,
    season: 2026,
    week: 0,
    seasonWeeks: 0,
    phase: 'season',
    clubs,
    players,
    managers,
    groups,
    news: [],
    lastResults: [],
    lastPlayerMatch: null,
    boardTrust: 60,
    objective: 1,
    lastSeasonSummary: null,
    settings: { currency: nation.defaultCurrency, wagePeriod: 'week' },
    nextId,
    staff: [],
    staffMarket: [],
    scouting: { assignments: [], known: {}, shortlist: [] },
    incomingBids: [],
    transferLog: [],
    overdraftWeeks: 0,
    stadium: stadiumFor(playerClub.stadiumCapacity, playerClub.town),
    sponsors: [],
    sponsorOffers: [],
    loans: [],
    freeManagers: [],
    managerRelation: 65,
    windowWishes: [],
    resignCooldown: 0,
    resignRequest: false,
    career: null,
    trophies: [],
    startSeason: 2026,
    managerSince: 202600,
  };
  playerClub.stadiumCapacity = stadiumCapacity(state.stadium);
  initTransferSystems(state, rng);
  startRecord(state, groups.find((g) => g.clubIds.includes(playerClub.id))?.tier ?? 5);
  state.rngState = rng.state;
  dressingRoomOf(state);
  return state;
}

/** Starting staff (a scout watching home and a physio), the staff market and foreign player pools. */
export function initTransferSystems(state: GameState, rng: Rng): void {
  const scout = createStaff(rng, state.nextId++, 'Scout', rng.int(1, 2), state.nation, worldNames(state));
  const physio = createStaff(rng, state.nextId++, 'Physio', 1, state.nation, worldNames(state));
  state.staff = [scout, physio];
  assignScout(state, scout.id, state.nation, {});
  refreshStaffMarket(state, rng);
  topUpPools(state, rng);
}
