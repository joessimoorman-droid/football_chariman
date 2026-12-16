// Core data types for the game state. Everything here must be plain JSON so
// that a save can be written straight to IndexedDB.

export type NationId = 'ENG' | 'ESP' | 'GER' | 'ITA' | 'FRA' | 'NED' | 'POR' | 'BEL' | 'CZE' | 'TUR' | 'NOR' | 'GRE' | 'AUT' | 'SCO' | 'POL';

export type Position =
  | 'GK' | 'CB' | 'LB' | 'RB' | 'LWB' | 'RWB'
  | 'CDM' | 'CM' | 'CAM' | 'LM' | 'RM' | 'LW' | 'RW' | 'ST';

export type Personality = 'Team player' | 'Leader' | 'Ego' | 'Mercenary' | 'Loyal' | 'Hothead';

export type Trait = 'Leader' | 'Injury prone' | 'Iron man' | 'Big game player' | 'Late bloomer' | 'Fan favourite';

export type ManagerStyle = 'Attacking' | 'Defensive' | 'Possession' | 'Counter' | 'Youth developer';

export type Difficulty = 'Easy' | 'Normal' | 'Hard';

export type Currency = '€' | '£' | '$';
export type WagePeriod = 'week' | 'month' | 'year';

export interface Player {
  id: number;
  clubId: number;
  firstName: string;
  lastName: string;
  age: number;
  nationality: string; // nation code or 'RoW'
  language: string;
  positions: Position[]; // first is the main position
  rating: number; // 1-100, true value
  potential: number; // hidden
  growthCurve: number; // -1..1: negative peaks early, positive late
  personality: Personality;
  traits: Trait[];
  fitness: number; // 0-100
  morale: number; // 0-100
  wage: number; // per week
  injuryWeeks: number;
  banMatches: number;
  yellows: number;
  seasonApps: number;
  seasonGoals: number;
  seasonAssists: number;
  seasonRatingSum: number;
  /** Finished club spells, oldest first (see playerHistory.ts). Missing in saves from before history was kept. */
  seasons?: PlayerSeason[];
  /** Where this season's not-yet-recorded stats were played. */
  stint?: PlayerStint;
  /** Seasons left on the contract, counting the current one. */
  contractYears: number;
  releaseClause?: number;
  /** Share of a future fee owed to the club this player was bought from. */
  sellOnPct?: number;
  /** Players outside the simulated nation play for a named foreign club. */
  abroadClub?: string;
  abroadTier?: number;
  /** Scouting region: a nation id or 'RoW'. */
  region: string;
  /** In the player club's youth academy rather than the first team. */
  academy?: boolean;
  /** Came through the player club's academy and was promoted to its first team. */
  homegrown?: boolean;
  /** Put up for sale by their club: on the public transfer list at a lower price. */
  listed?: boolean;
  /** Season they became a free agent; long-unsigned free agents retire. */
  freeSince?: number;
  /** 0-1, fixes where the true rating sits inside a scouting band. */
  bandSeed: number;
  /** Starts the player expects out of the club's league matches, as a share 0-1. */
  expectedPlaytime: number;
  recentStarts: number; // rolling, decays each week
  /** Rating when the current season started, to show who is improving. */
  seasonStartRating?: number;
  /** Out on loan from the player club to another club. The player still belongs to his own club (clubId). */
  loan?: PlayerLoan;
  /** Handed in a transfer request at the player club: listed when the chairman agreed, refused otherwise. */
  transferRequest?: 'listed' | 'refused';
}

/** One club spell in a season. Short keys keep saves small: there is a row for every player every season. */
export interface PlayerSeason {
  /** Season (starting year). */
  s: number;
  /** Club id; 0 for a club outside the simulated leagues, named in n. */
  c: number;
  n?: string;
  /** League tier of the club that season; 6 is non-league, 0 unknown. */
  t: number;
  /** Appearances and goals. */
  a: number;
  g: number;
  /** Assists, when there were any. */
  as?: number;
  /** Average match rating times 100, when he played. */
  r?: number;
  /** On loan there. */
  l?: 1;
}

/** The club a player's open stats this season belong to. */
export interface PlayerStint {
  s: number;
  club: number;
  name?: string;
  tier: number;
  loan?: 1;
}

/** A spell out on loan (not to be confused with bank loans, see Loan). */
export interface PlayerLoan {
  /** Host club id, or 0 for a non-league side outside the simulated leagues. */
  clubId: number;
  clubName: string;
  /** League tier of the host; 6 for non-league. */
  tier: number;
  /** When the player comes back, as season*100+week. */
  endsAt: number;
  /** Share of the wage the host club pays, 0-100. */
  hostWagePct: number;
  startRating: number;
  startSeason: number;
  startWeek: number;
  apps: number;
  goals: number;
  /** Non-league only: chance of starting each match week. */
  playShare?: number;
}

export interface Manager {
  id: number;
  name: string;
  age: number;
  quality: number; // 1-100
  style: ManagerStyle;
  formation: FormationId;
  personality: Personality;
  wage: number;
  /** 1-5: ambitious managers want bigger jobs. */
  ambition: number;
  contractYears: number;
}

export type FormationId = '4-4-2' | '4-3-3' | '4-2-3-1' | '3-5-2' | '5-3-2';

export type KitPattern =
  | 'plain' | 'sleeves' | 'stripes' | 'pinstripes' | 'hoops' | 'halves' | 'quarters' | 'sash' | 'band' | 'chevron' | 'tricolour';

export interface Kit {
  primary: string;
  secondary: string;
  /** Third colour, used by the three-colour designs (tricolour, and the edges of a sash or band). */
  tertiary?: string;
  /** Saves from before kits had designs have none, which reads as plain. */
  pattern?: KitPattern;
}

export type BadgePattern = 'plain' | 'stripes' | 'hoops' | 'halves' | 'sash' | 'quarters' | 'cross' | 'band' | 'chevron';

export type BadgeShape =
  | 'shield' | 'circle' | 'diamond' | 'square' | 'heater' | 'oval' | 'french' | 'ogee' | 'hexagon' | 'pennant' | 'roundel';

/** One design drawn on a crest, in a 100 by 100 box: a shape or figure from emblems.ts, or up to four letters. */
export interface BadgeLayer {
  emblem: string;
  /** Letters, for the 'text' emblem. */
  text?: string;
  colour: string;
  /** Centre, 0-100. */
  x: number;
  y: number;
  /** 1 fills about half the crest. */
  size: number;
  rotate?: number;
}

export interface Badge {
  shape: BadgeShape;
  icon: string; // a single emoji-free glyph from a fixed list; drawn when there are no layers
  /** Second-colour pattern across the crest; older saves have none, which reads as plain. */
  pattern?: BadgePattern;
  /** Crest colours; missing ones follow the home kit (main, pattern and rim in the second colour). */
  fill?: string;
  patternColour?: string;
  rim?: string;
  /** Designs drawn in order, the first at the back. When set they replace the icon. */
  layers?: BadgeLayer[];
}

export interface ClubFinances {
  balance: number;
  ticketPrice: number;
  /** Totals for the current season, by category. */
  season: Record<string, number>;
  lastWeek: Record<string, number>;
  history: FinanceSeason[];
  /** Finished weeks of this season and the one before, by category. Saves from before this was added start empty. */
  weeks?: FinanceWeek[];
}

export interface FinanceSeason {
  season: number;
  income: number;
  spend: number;
  balance: number;
  /** Totals by category, including the summer break after the season. Missing for seasons played before this was recorded. */
  byKey?: Record<string, number>;
}

export interface FinanceWeek {
  season: number;
  /** 1-based week of the season that this money came in or went out. */
  week: number;
  data: Record<string, number>;
}

export interface Club {
  id: number;
  name: string;
  shortName: string;
  town: string;
  kit: Kit;
  /** Away kit; saves from before away kits have none, and awayKitOf() makes one. */
  awayKit?: Kit;
  badge: Badge;
  reputation: number; // 1-100
  fanbase: number; // number of fans
  fanMood: number; // 0-100
  stadiumCapacity: number;
  managerId: number;
  isPlayer: boolean;
  /** Cash and sponsor strength only matter in detail for the player club. */
  finances: ClubFinances;
  sponsorStrength: number; // 0-10 setup slider
  trainingGround: number; // 1-10
  academy: number; // 1-10
  history: { season: number; tier: number; position: number; group: string }[];
}

export interface Fixture {
  id: number;
  week: number;
  home: number;
  away: number;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
}

export interface LeagueGroup {
  id: string; // e.g. ENG-5-A
  name: string;
  tier: number;
  clubIds: number[];
  fixtures: Fixture[];
}

export interface TableRow {
  clubId: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

export interface MatchEvent {
  minute: number;
  type: 'goal' | 'disallowed' | 'yellow' | 'red' | 'sub' | 'injury' | 'chance' | 'keeper';
  side: 'home' | 'away';
  playerId: number;
  assistId?: number;
  otherPlayerId?: number; // the player coming on for a sub
  secondYellow?: boolean; // a red that came from two yellows (shorter ban)
  text: string;
}

export interface LineupEntry {
  playerId: number;
  slot: Position;
  rating?: number; // match rating 1-10
}

export interface MatchResult {
  fixtureId: number;
  groupId: string;
  week: number;
  home: number;
  away: number;
  homeGoals: number;
  awayGoals: number;
  events: MatchEvent[];
  homeLineup: LineupEntry[];
  awayLineup: LineupEntry[];
  homeSubs: number[];
  awaySubs: number[];
  attendance: number;
  /** Strength breakdown shown on the match screen. */
  homeStrength: StrengthBreakdown;
  awayStrength: StrengthBreakdown;
  /** Minutes each player was on the pitch. */
  minutes?: Record<number, number>;
}

export interface StrengthBreakdown {
  rating: number;
  chemistry: number;
  manager: number;
  moraleHome: number;
  total: number;
}

export interface NewsItem {
  id: number;
  week: number;
  season: number;
  title: string;
  body: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface SeasonSummary {
  season: number;
  tier: number;
  groupName: string;
  position: number;
  outcome: 'promoted' | 'relegated' | 'stayed' | 'champions';
  objective: string;
  objectiveMet: boolean;
  playoffNotes: string[];
  movements: string[];
  /** How the club did in the cups this season. */
  cupNotes?: string[];
  /** The club is in the off-season playoffs, so its outcome is not settled yet. */
  playoffPending?: boolean;
}

export type MoneyStyle = 'short' | 'full';

export interface Settings {
  currency: Currency;
  wagePeriod: WagePeriod;
  /** Short amounts (€1.2m) or every digit (€1,200,000). Missing in older saves: short. */
  moneyStyle?: MoneyStyle;
  /** First-visit tips on each screen. Missing in older saves: on. */
  tips?: boolean;
  /** Tips already dismissed. */
  seenTips?: string[];
}

export interface SetupSliders {
  cash: number;
  squad: number;
  stadium: number;
  training: number;
  academy: number;
  fanbase: number;
  sponsors: number;
}

export type Phase = 'season' | 'seasonEnd';

export type StaffRole = 'Scout' | 'Head of Youth' | 'Physio' | 'GK coach' | 'DEF coach' | 'MID coach' | 'ATT coach';

export interface Staff {
  id: number;
  name: string;
  role: StaffRole;
  stars: number; // 1-5
  wage: number; // per week
  age: number;
}

export interface ScoutFilters {
  position?: Position;
  maxAge?: number;
  minRating?: number;
  maxFee?: number;
}

export interface ScoutAssignment {
  scoutId: number;
  region: string;
  filters: ScoutFilters;
  /** Weeks until the next batch of reports. */
  weeksLeft: number;
}

export interface KnownPlayer {
  playerId: number;
  weeksWatched: number;
  /** Best scout stars that has watched the player. */
  stars: number;
  foundWeek: number;
  foundSeason: number;
}

export interface Scouting {
  assignments: ScoutAssignment[];
  known: Record<number, KnownPlayer>;
  shortlist: number[];
}

export interface IncomingBid {
  id: number;
  playerId: number;
  fromClub: number; // club id, or 0 for a foreign club
  fromName: string;
  fee: number;
  expiresWeek: number;
  countered?: boolean;
}

export interface TransferRecord {
  season: number;
  week: number;
  playerName: string;
  fromName: string;
  toName: string;
  fee: number;
  /** In from the player club's point of view. */
  direction: 'in' | 'out';
}

export type StandName = 'North' | 'East' | 'South' | 'West';

export interface Stand {
  name: StandName;
  level: number; // 0-9 capacity level
  seated: boolean;
  roof: boolean;
}

export type ProjectKind = 'capacity' | 'seats' | 'roof' | 'pitch' | 'kiosks' | 'shop' | 'vip' | 'training' | 'academy';

export interface Project {
  id: number;
  kind: ProjectKind;
  stand?: number; // index into stands for stand works
  weeksLeft: number;
  totalWeeks: number;
  cost: number;
}

export interface Stadium {
  name: string;
  stands: Stand[];
  pitch: number; // 1-5
  kiosks: number; // 0-3
  shop: number; // 0-3
  vip: number; // 0-3
  projects: Project[];
}

export type SponsorSlot = 'Main shirt' | 'Sleeve' | 'Kit supplier' | 'Stadium name' | 'Pitch-side boards';

export interface SponsorDeal {
  id: number;
  slot: SponsorSlot;
  company: string;
  perWeek: number;
  seasons: number; // seasons left, counting the current one
  /** Old multi-season deals only: extra share of the yearly value paid on promotion. */
  promotionBonusPct?: number;
  /** Season deals: the target that pays the bonus at the end of the season. */
  target?: SponsorTarget;
  /** Paid once at season end if the target is met. */
  bonus?: number;
  /** Set once the target is settled at season end. */
  outcome?: 'met' | 'missed';
}

export type SponsorTargetKind = 'position' | 'promotion' | 'goalsFor' | 'goalsAgainst' | 'homeWin' | 'cupRound';

/**
 * position: finish at or above value. promotion: go up. goalsFor: score at least
 * value league goals. goalsAgainst: concede at most value. homeWin: beat club
 * value at home in the league. cupRound: reach cup round index value (the number
 * of rounds means win the cup).
 */
export interface SponsorTarget {
  kind: SponsorTargetKind;
  value: number;
  label: string;
  season: number;
}

export interface Loan {
  id: number;
  principal: number;
  weeklyPayment: number;
  weeksLeft: number;
  ratePct: number;
}

export interface CareerSummary {
  reason: 'resigned';
  seasons: number;
  startSeason: number;
  endSeason: number;
  titles: string[];
  promotions: number;
  relegations: number;
  bestTier: number;
  bestSignings: string[];
}

/** One answer to a club event, shown as a button. */
export interface EventChoice {
  label: string;
  /** What the answer will do, in a few words. */
  hint: string;
  /** Money it costs up front, if any. */
  cost?: number;
}

/** A club event waiting for the chairman's answer. */
export interface PendingEvent {
  id: number;
  key: string;
  title: string;
  body: string;
  choices: EventChoice[];
  /** Ids and amounts the event was built around, e.g. the player it is about. */
  data: Record<string, number | string>;
  season: number;
  week: number;
}

/** A short-lived boost or dip left behind by an event. */
export interface ClubEffect {
  kind: 'demand' | 'merch';
  /** Multiplier while it lasts, e.g. 1.2 for 20% more. */
  mult: number;
  weeksLeft: number;
  label: string;
}

export interface ClubEvents {
  pending: PendingEvent | null;
  /** Event key -> event week (see eventWeek) when it last happened. */
  lastSeen: Record<string, number>;
  /** Event week of the last choice event, to space them out. */
  lastChoiceAt: number;
  effects: ClubEffect[];
}

/** A named friendship or feud between two players at the player club. */
export interface Bond {
  id: number;
  kind: 'friendship' | 'feud';
  a: number;
  b: number;
  /** Why it started, shown in the dressing room, e.g. "Both from Spain". */
  reason: string;
  season: number;
  week: number;
}

export interface DressingRoom {
  bonds: Bond[];
}

export interface GameState {
  version: number;
  slot: number;
  savedAt: number;
  /** Stable id for this career across devices, used by cloud saves. */
  careerId?: string;
  /** Counts the player's actions, so a sync can tell whether this copy changed. */
  changes?: number;
  rngState: number;
  nation: NationId;
  chairmanName: string;
  difficulty: Difficulty;
  playerClubId: number;
  season: number; // starting year, e.g. 2026
  week: number; // 0-based week within the season calendar
  seasonWeeks: number;
  phase: Phase;
  clubs: Record<number, Club>;
  players: Record<number, Player>;
  managers: Record<number, Manager>;
  groups: LeagueGroup[];
  news: NewsItem[];
  lastResults: MatchResult[]; // last week's results for the player's tier
  lastPlayerMatch: MatchResult | null;
  boardTrust: number; // 0-100
  objective: ObjectiveLevel;
  lastSeasonSummary: SeasonSummary | null;
  /** Next season's league membership, worked out at season end. */
  pendingGroups?: Record<string, number[]> | null;
  settings: Settings;
  nextId: number;
  staff: Staff[];
  staffMarket: Staff[];
  scouting: Scouting;
  incomingBids: IncomingBid[];
  transferLog: TransferRecord[];
  /** Consecutive weeks spent overdrawn; long runs bring a transfer embargo. */
  overdraftWeeks: number;
  stadium: Stadium;
  sponsors: SponsorDeal[];
  sponsorOffers: SponsorDeal[];
  loans: Loan[];
  /** Managers without a club, available to hire. */
  freeManagers: number[];
  /** 0-100: how the manager feels about the chairman. */
  managerRelation: number;
  /** Wishlist positions at the start of the current window, to judge whether you listened. */
  windowWishes: string[];
  /** Week number (absolute) before which the board will not ask again. */
  resignCooldown: number;
  /** season*100+week when the current manager was appointed; protects against early poaching. */
  managerSince?: number;
  resignRequest: boolean;
  career: CareerSummary | null;
  trophies: string[];
  startSeason: number;
  /** This season's domestic cup. Missing in saves from before cups existed. */
  cup?: Cup | null;
  /** The latest Continental Champions Cup: played after the season it follows, then kept to look back on. */
  continental?: ContinentalCup | null;
  /** The promotion and relegation playoffs, played in the off-season. Null or missing once settled (and in saves from before they were played week by week). */
  playoffs?: Playoffs | null;
  /** Set when the club wins the Continental Champions Cup, the game's win condition. */
  victory?: Victory | null;
  /** season*100+week whose midweek cup ties have been played on their own, so the weekend keeps their money in last week's figures. */
  midweekPlayed?: number;
  /** Random club events. Missing in saves from before events existed. */
  events?: ClubEvents;
  /** Things that happened since the chairman last looked, shown as a pop-up. Missing in older saves. */
  alerts?: GameAlert[];
  /** Version of the one-time name clean-up this save has had (see nameMigration.ts). Missing means 1: the old name pools. */
  namesVersion?: number;
  /** Transfer deadline day for the window that is about to close. Missing in older saves. */
  deadline?: DeadlineDay | null;
  /** Friendships and feuds at the player club. Missing in saves from before the dressing room. */
  dressingRoom?: DressingRoom;
  /** Records kept for the career summary (see career.ts). Missing in older saves; built on first use. */
  record?: CareerRecord;
  /** Achievements earned in this career and what they need remembered (see achievements.ts). Missing in older saves; built on first use. */
  achievements?: CareerAchievements;
}

/** Achievements as one career sees them. The chairman profile keeps the ones earned across all careers (see profile.ts). */
export interface CareerAchievements {
  /** Achievement id -> when it was earned in this career. */
  earned: Record<string, { season: number; week: number }>;
  /** The club has taken a bank loan at some point. */
  tookLoan?: boolean;
  /** Season in which the chairman last refused the board's request to resign. */
  refusedResign?: number;
  /** Season in which the club was bottom of its league at the halfway point. */
  bottomAtHalfway?: number;
  /** The manager in charge and since when (season*100+week), to see how long the chairman stands by him. */
  manager?: { id: number; since: number };
  /** Real time (ms) the chairman profile first saw this career, so a profile reset can leave older careers out. */
  since?: number;
}

/** A club legend: totals for one player across their seasons at the chairman's club. */
export interface CareerPlayerTotals {
  name: string;
  position: string;
  apps: number;
  goals: number;
  seasons: number;
}

/** What happened in one season, beyond the league finish kept in Club.history. */
export interface CareerSeasonLog {
  season: number;
  topScorer?: { name: string; goals: number };
  bestPlayer?: { name: string; avg: number };
  /** How the club did in the domestic and continental cups. */
  cups: string[];
}

export interface CareerRecord {
  /** The club on day one. Missing for careers started before records were kept. */
  start?: { season: number; tier: number; reputation: number; fanbase: number; capacity: number };
  seasons: CareerSeasonLog[];
  /** Player id -> totals from finished seasons. The current season is added live. */
  players: Record<number, CareerPlayerTotals>;
  biggestWin?: { us: number; them: number; opponent: string; competition: string; season: number };
  recordCrowd?: { attendance: number; opponent: string; season: number };
  peakBalance?: { amount: number; season: number };
  managers?: string[];
}

/** Something worth a pop-up: the window opening or closing, a bid, a youth intake. */
export interface GameAlert {
  id: number;
  kind: 'windowOpen' | 'windowClosed' | 'bid' | 'youth' | 'sponsor' | 'deadline' | 'manager' | 'finance' | 'contract';
  title: string;
  body: string;
  tone: 'good' | 'bad' | 'neutral';
  season: number;
  week: number;
}

/** The last day of a transfer window, played hour by hour if the chairman takes part. */
export interface DeadlineDay {
  /** season*100+week of the window's last week, so each window gets one. */
  key: number;
  /** Hours played so far, 0-12. */
  hour: number;
  /** Taking part and hours are left. False once skipped or finished. */
  active: boolean;
  /** What happened, newest first. */
  log: { hour: number; text: string; tone: 'good' | 'bad' | 'neutral' }[];
}

// ---------- cups ----------

/** One knockout tie. Two-legged ties are played first at home's ground, then at away's. */
export interface CupTie {
  id: number;
  home: number;
  away: number;
  /** Goals for [home club, away club] in each leg played so far, whatever the ground. */
  legs: [number, number][];
  twoLegs: boolean;
  /** One-off final at a neutral ground. */
  neutral?: boolean;
  /** The player club was offered to give up home advantage for this tie (see cups.ts bigStadiumOffer). */
  moveOffered?: boolean;
  /** Club that gave up its home tie to play at the bigger ground and gets half the gate. */
  gateShare?: number;
  winner?: number;
  /** Shoot-out score, winner first, when the tie finished level. */
  pens?: string;
}

export interface CupRound {
  name: string;
  /** When each leg is played (one entry for one-off ties): a week for the domestic cup, a matchday for the continental cup. */
  weeks: number[];
  ties: CupTie[];
  /** Clubs that skip this round and go straight into the next one. */
  byes: number[];
}

export interface Cup {
  name: string;
  season: number;
  /** Planned weeks for every round, drawn one round at a time. */
  schedule: number[][];
  roundNames: string[];
  rounds: CupRound[];
  /** Every club that entered, best ranked first. */
  entrants: number[];
  /** Tiered entry: round 1 is tier 5 only, each later round adds the next tier up. Missing in the first cups, where everyone entered in round 1. */
  tiered?: boolean;
  winner?: number;
}

/**
 * The Continental Champions Cup, played after the league season ends and
 * finished before the next one starts. It runs in matchdays (steps).
 */
export interface ContinentalCup {
  name: string;
  /** The league season it follows. */
  season: number;
  /** Next matchday to play, 0-based; CONTINENTAL_STEPS when it is over. */
  step: number;
  /** Groups of four, double round robin. Uses tier 0; fixture weeks are matchdays. */
  groups: LeagueGroup[];
  groupSteps: number[];
  /** Matchdays of the knockout rounds: qualifying round, last 16, quarter-finals, semi-finals, final. */
  koSteps: number[][];
  knockout: CupRound[];
  /** Clubs from abroad, kept apart from the national leagues. Players and managers are dropped once they are out. */
  foreignClubs: Record<number, Club>;
  foreignManagers: Record<number, Manager>;
  foreignPlayers: Record<number, Player>;
  /** Nation code of every entrant. */
  nationOf: Record<number, string>;
  /** League finish of every entrant in its nation's top tier. */
  finish: Record<number, number>;
  winner?: number;
}

export interface Victory {
  season: number;
  seasons: number;
  /** The victory screen has been closed; the career goes on. */
  seen: boolean;
}

export type ObjectiveLevel = 0 | 1 | 2 | 3 | 4; // avoid relegation .. promotion

/** One promotion playoff bracket: knockout rounds drawn one at a time, played in the off-season. */
export interface PlayoffBracket {
  tier: number;
  /** Entrants, best seed first. */
  seeds: number[];
  legs: 1 | 2;
  finalLegs: 1 | 2;
  /** Rounds drawn so far; ties use off-season weeks (0-based). */
  rounds: CupRound[];
  winner?: number;
}

/** A playoff between a club of the tier above and one from this tier, for one place in the higher league. */
export interface PlayoffSwap {
  /** The lower tier. */
  tier: number;
  defender: number;
  /** Missing until the lower tier's playoff has a winner. */
  challenger?: number;
  /** Index of the bracket whose winner challenges, when the challenger is not a fixed league position. */
  fromBracket?: number;
  legs: 1 | 2;
  round?: CupRound;
}

export interface Playoffs {
  /** The league season they decide. */
  season: number;
  brackets: PlayoffBracket[];
  swaps: PlayoffSwap[];
  /** Clubs going up and down so far, per tier (index tier - 1). */
  promoted: number[][];
  relegated: number[][];
  /** Result lines per tier. */
  notes: Record<number, string[]>;
  /** Everything is played and next season's leagues are worked out. */
  settled: boolean;
}
