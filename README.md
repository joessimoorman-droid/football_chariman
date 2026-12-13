# Football Chairman

A phone-first football chairman game: take a fifth-tier nobody club all the way to the Continental Champions Cup. You never pick tactics. You hire the manager, supply the players and run the money. Fictional clubs and players in 8 real countries.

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
npm run build    # production build in dist/
```

## What's in this first prototype

- New career setup: nation, club name, kit colours, badge, chairman name, difficulty and the resource sliders with presets.
- All 8 nations with 5 tiers each, using the league structures in the design doc: group sizes, direct promotion and relegation, promotion playoffs and the playoffs against the tier above (Germany, France, Netherlands, Portugal).
- Weekly loop with news, a Continue button, and pre-season.
- Match day: both lineups and a strength comparison before kick-off, Play (live ticking scoreboard with goals, disallowed goals, cards, subs and injuries) or Skip to result, player ratings, then the other results.
- League tables for every tier and group, with promotion, playoff and relegation zones.
- Squad screen with the manager, player cards and chemistry broken into plus and minus factors.
- Basic finances: tickets (you set the matchday price with a crowd preview), season tickets, food and drink, merchandise, sponsors, TV money, prize money, wages, staff, stadium upkeep and overdraft interest.
- Season end: playoffs, promotion and relegation, board target, prize money, then ageing, retirements, a youth intake and the next season.
- Settings for currency and how wages are shown. Three save slots.
- Staff: hire and let go of scouts, a Head of Youth, a physio and four coaches, rated 1 to 5 stars. Better staff only join clubs with enough reputation.
- Scouting: send scouts to your own nation, any of the other 7 or Rest of World. They report names every week or two (each search filter adds a week), and ratings show as bands that narrow with better scouts and weeks of watching your shortlist.
- Transfers: summer and winter windows, fee talks with the selling club (sell-on clauses, release clauses), contract talks with the agent (wage, signing fee, length, optional release clause), three rounds each. Other clubs bid for your players; accept, ask for more or reject. Contracts run down and players leave for free unless renewed; you can also release players. Two months in the red brings a transfer embargo.
- The manager's wishlist of positions that are thin or weak.

## Tuning

All balance numbers live in [`src/game/config.ts`](src/game/config.ts). Match strength uses the design doc's weighting: team rating 50%, chemistry 20%, manager 15%, morale and home advantage 15%, plus luck.

## Coming next

Loans of players, the domestic cup, stadium building, sponsors and loans, random events, managers hiring and firing, and the Continental Champions Cup.
