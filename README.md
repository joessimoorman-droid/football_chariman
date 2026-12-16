# Football Chairman

A phone-first football chairman game: take a fifth-tier nobody club all the way to the Continental Champions Cup. You never pick tactics. You hire the manager, supply the players and run the money. Fictional clubs and players in 15 real countries.

> **Work in progress.** The game is still in development. Changes don't need to keep existing careers, saves or settings working: features can be reworked, rebalanced or locked away without a migration, and old saves may stop loading.

Built with TypeScript, React and Vite. Saves stay on the device (IndexedDB), and it works offline once loaded.

## Play it

Once GitHub Pages is switched on for this repository (Settings → Pages → Source: **GitHub Actions**), every push to `main` publishes the game to:

https://joessimoorman-droid.github.io/football_chariman/

Open that link on your phone. To get it full screen, use your browser's "Add to Home Screen".

## Run it locally

```bash
npm install
npm run dev      # then open the printed address; add --host to try it from a phone on the same Wi-Fi
npm test         # engine tests: every nation plays two full seasons
npm run balance  # the long balance run: every nation plays 15 seasons and reports tier quality, wages and the first season's money
npm run build    # production build in dist/
```

## What's in this first prototype

- New career setup: nation, club name, kit colours, badge, chairman name, difficulty and the resource sliders with presets.
- 15 nations, the associations that send at least two clubs to the real Champions League: England, Italy, Spain, Germany, France, the Netherlands, Portugal, Belgium, Czechia, Turkey, Norway, Greece, Austria, Scotland and Poland. Each has 5 tiers using its real league structure, simplified: group sizes, direct promotion and relegation, promotion playoffs and the playoffs against the tier above (Germany, France, Netherlands, Portugal, Norway, Scotland). Small top flights play each other more than twice: Austria and Scotland's top tiers meet three times, Scotland's 10-club leagues four times. League and cup names are fictional.
- Weekly loop with news, a Continue button, and pre-season.
- Match day: both lineups and a strength comparison before kick-off, Play (live ticking scoreboard with goals, disallowed goals, cards, subs and injuries) or Skip to result, player ratings, then the other results.
- League tables for every tier and group, with promotion, playoff and relegation zones.
- Squad screen with the manager, player cards and chemistry broken into plus and minus factors.
- Basic finances: tickets (you set the matchday price with a crowd preview), season tickets, food and drink, merchandise, sponsors, TV money, prize money, wages, staff, stadium upkeep and overdraft interest.
- Season end: playoffs, promotion and relegation, board target, prize money, then ageing, retirements and the next season.
- Settings (⚙ in the top bar, also under Club → Tickets): currency (€, £ or $), short or full amounts (€1.25m or €1,250,000), and wages per week, month or year, which contract talks follow too. Short tips the first time you open each tab, which you can switch off. Three save slots.
- Career summary under League → History, and again when you resign or win the Continental Champions Cup: season by season (league finish, top scorer, cup runs), the trophy cabinet, club legends by appearances and goals, biggest signings and sales, records (biggest win, record home crowd, most money in the bank) and how the club grew. Careers from before it fill in what they can from the league history and start the rest from then on.
- Staff: hire and let go of scouts, a Head of Youth, a physio and four coaches, rated 1 to 5 stars. Better staff only join clubs with enough reputation.
- Scouting: send scouts to your own nation, any of the other 14 or Rest of World. They report names every week or two (each search filter adds a week), and ratings show as bands that narrow with better scouts and weeks of watching your shortlist.
- Transfers: summer and winter windows, fee talks with the selling club (sell-on clauses, release clauses), contract talks with the agent (wage, signing fee, length, optional release clause), three rounds each. Other clubs bid for your players; accept, ask for more or reject. Contracts run down and players leave for free unless renewed; you can also release players. Two months in the red brings a transfer embargo.
- The manager's wishlist of positions that are thin or weak.
- Transfer list: clubs at home and abroad list players they want to sell, at lower asking prices, and free agents (out-of-contract players in every region) cost no fee. Every market row shows the rating and potential bands. Shortlist anyone from the list and any of your scouts will watch them, narrowing the bands each week. Free agents nobody signs for a season drop out of the game.
- Clubs run by the game trade among themselves: in every window they sign free agents, take players other clubs have listed and buy the best players from lower divisions. The moves show in player histories and under Transfers → History → Around the league. A player who changed clubs can't move again in the same season (the summer window counts towards the season that follows), so you can't buy, list or receive bids for him until then. Clubs run by the game never make up new senior players: each summer they bring through two to four youngsters from their own academy (better academies bring more, and better ones), then fill the rest of the squad with free agents and transfers.
- Stadium: four stands you expand level by level, convert to seats or put a roof on, plus the pitch, food and drink kiosks, the club shop, VIP boxes, the training ground and the academy. Building takes weeks and a stand under work holds a third of its fans; close every stand and home matches move away.
- Sponsors: five slots (main shirt, kit supplier, stadium name, sleeve, pitch-side boards), each with short, medium and long offers, some with a promotion bonus. The naming sponsor renames the ground.
- Bank loans (up to two, limit based on reputation and the ground, rate based on board trust) with early payoff. Overdraft steps: interest, then a transfer embargo after 8 weeks, then a forced sale of your most valuable player every 16 weeks.
- Manager market: free managers and managers at other clubs (with a buyout fee); pay off your current manager's contract to replace them. Your relationship with the manager rises and falls with the wishlist and the board target; an unhappy manager gets less from the team and may walk out, and ambitious ones get poached by bigger clubs. Other clubs sack managers who are struggling.
- Board: if board trust and fan mood both hit rock bottom, the board asks you to resign. Refuse and fight on, or step down and see your career summary.
- Random club events: about one decision every five to eight weeks (an investor wants in, a player is caught in a nightclub, the manager slams the board on TV, a sponsor scandal, storm damage, fans protesting ticket prices and more), plus news that just happens (tax refunds, a viral training goal, flu in the dressing room). Every decision has a safe answer; some answers are gambles. Some leave a boost to ticket demand or shirt sales for a few weeks. All the events and their numbers live in [`src/game/events.ts`](src/game/events.ts).
- Youth academy: a yearly intake late in the season, sized and shaped by the academy level and the Head of Youth. Academy players don't count toward the squad; promote them or they leave at 19.

- Domestic cup: round 1 is tier 5 only, and each later round adds the next tier up (tier 4, then 3, and so on), with a bye when the numbers are odd. One-off ties played midweek, the lower-tier club at home, penalties after a draw and a neutral-ground final. Prize money grows round by round, and home ties bring a full gate. When the draw gives you a home tie against a club with more fans than your ground has seats, you're asked whether to play it at their ground instead: no home advantage, but half the gate comes to you in one payment (shown as Cup gate share in Finances).
- Continental Champions Cup, the game's goal: played after the league season with squads frozen. 40 clubs enter, with places set by each nation's rank (`rank` in [`src/game/nations.ts`](src/game/nations.ts), `continentalPlaces` in [`src/game/config.ts`](src/game/config.ts)): every champion goes straight into the groups, as do the runners-up of the top 6 nations and the 3rd-placed clubs of the top 3, 24 in all. The other 16 (4th in England, Italy and Spain; 3rd and 4th in Germany; 3rd in France and the Netherlands; runners-up from rank 7 down) play a two-legged qualifying round for the last 8 places, the stronger half seeded against the weaker half and never two clubs from one nation. Groups of four, two-legged last 16, quarter-finals and semi-finals, then a one-off final. Big prize money at every stage. Win it and the victory screen sums up your career, then you can keep playing.
- Cups live under League → Cup and League → Continental, and cup ties show up in your fixtures and on the home screen.
- Club pages: tap any club in a league table, fixture, result or cup tie to see its league place, manager, ground, squad (with your scouts' rating estimates and this season's apps, goals and average rating) and past league finishes.
- Player histories: every player's career, season by season and club by club (appearances, goals, assists, average match rating, loans marked), with totals. Shown on your own player cards, on transfer cards and from club pages. Careers from before this was added start recording from the season in progress ([`src/game/playerHistory.ts`](src/game/playerHistory.ts)).
- Dressing room (Squad → Dressing room): every player is a positive, neutral or negative influence (leaders and team players lift the group; unhappy egos, hotheads, mercenaries and players who want out drag it down), and the sum sets a dressing room atmosphere factor in everyone's chemistry. Named friendships (same country, same language, came up together) give both players a chemistry boost, and selling one upsets the other. Feuds come up as events ("your strikers refuse to pass to each other"): settle them or they hurt both players' chemistry until they blow over. Very unhappy players hand in transfer requests, which lowers their value; refuse one and he sours the dressing room until he cheers up. The numbers live in [`src/game/dressingRoom.ts`](src/game/dressingRoom.ts).
- Achievements: 60 goals earned once per chairman, in any career and on any difficulty, and kept on the device (win a first promotion, finish a league season unbeaten, win the title without ever taking a bank loan, win the title in every nation and more). Every nation adds two: its title on any difficulty, and its title on Normal or Hard. A banner shows when one is earned, without stopping quick sim. Each career also carries what it earned in its save, so a backup file or a cloud save brings them to another device. Every achievement and its check live in [`src/game/achievements.ts`](src/game/achievements.ts).
- Nation difficulty: every nation has one to five stars, from its rank (rank 1 has five, ranks 2 to 4 four, ranks 5 to 7 three, ranks 8 to 11 two, the rest one), shown wherever a nation is chosen. A full tier of player quality lies between England and the weakest nations (`strength` in [`src/game/nations.ts`](src/game/nations.ts)). The stars also change the start (`NATION_DIFFICULTY` in [`src/game/config.ts`](src/game/config.ts)): your first squad and manager are a point ahead of the fifth tier at one star and three behind at five, and the clubs of a tier lie further apart in a hard nation, so its best clubs are further ahead in the first seasons. Wages follow ratings, so a strong nation's wage bill takes a bigger share of a fifth-tier club's income.
- League unlocking: a first career can start in any nation, and after that the other nations are locked. Reaching the top tier of a nation for the first time, on any difficulty, gives one pick to unlock another nation for new careers. Winning a nation's title on Normal opens Hard mode there; a title on Easy does not. The chairman profile, on the title screen and under League → History, shows every nation's state (locked, open, top tier reached, title on Normal, title on Hard) next to the achievements, and can be reset from the title screen to start over. Locks only apply to the new career setup; the engine plays any nation. The profile lives in [`src/game/profile.ts`](src/game/profile.ts).

## Tuning

All balance numbers live in [`src/game/config.ts`](src/game/config.ts). Match strength weighs team rating 55%, chemistry 20%, manager 10%, and morale and home advantage 15%, plus luck. (The design doc had rating 50% and manager 15%; the manager weight was lowered so a much better squad is a clear favourite even under a weak manager.)

## Names

Players, managers and staff get names that fit their nationality, drawn from real first-name and surname frequencies (smoothed as `frequency ** 0.6` so the most common names do not crowd out the rest). No two players at a club share a name, and repeats across a league are avoided. Nationalities without their own data use a related country or a Rest of World mix. The generator lives in [`src/game/personNames.ts`](src/game/personNames.ts); careers from before it get their duplicate player names replaced once when loaded ([`src/game/nameMigration.ts`](src/game/nameMigration.ts)).

## Credits

Names data from Onomaverse (https://onomaverse.com/datasets), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The bundled copy is cleaned and trimmed; see [`data/onomaverse/`](data/onomaverse/) for the changes, the licence and the upstream notice.
