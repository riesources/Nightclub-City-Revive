# Nightclub City - Revive

An unofficial fan reconstruction of the 2010 Facebook/browser game **Nightclub City** (Booyah). It is rebuilt as a standalone browser game that runs locally, using public walkthroughs, reviews and screenshots as evidence.

The layout, characters, furniture and interface are modelled closely on historical screenshots. Everything is **drawn fresh in code**, and the music is **original, generated live**. The game contains **no original code, art or music**. See [`docs/EVIDENCE_REGISTER.md`](docs/EVIDENCE_REGISTER.md) for what is historical and what is proposed.

![Nightclub City - Revive club view](docs/screenshots/club.png)

![Main Street, the second club](docs/screenshots/main-street.png)

![Twilight Acropolis, marble ruins under a crescent moon](docs/screenshots/twilight-acropolis.png)

![Nashville, the third club](docs/screenshots/nashville.png)

![Neon Grid City, the inside of a computer](docs/screenshots/neon-grid-city.png)

![Gaslight District, brass, steam and green gas lamps](docs/screenshots/gaslight-district.png)

| DJ card | Guest card | Decorate |
|---|---|---|
| ![DJ card](docs/screenshots/dj.png) | ![Guest card](docs/screenshots/guest.png) | ![Build mode](docs/screenshots/build.png) |
| **Dressing room** | **Workers** | **Parties** |
| ![Dressing room](docs/screenshots/dress.png) | ![Workers panel](docs/screenshots/workers.png) | ![Party planner](docs/screenshots/party.png) |
| **Seating** | **More furniture** | **World map** |
| ![Guests sitting](docs/screenshots/seating.png) | ![More furniture](docs/screenshots/furniture2.png) | ![World map](docs/screenshots/map.png) |
| **Progress** | **Furniture pack** | **Inventory** |
| ![Progress screen](docs/screenshots/progress.png) | ![Furniture pack](docs/screenshots/furniture.png) | ![Inventory](docs/screenshots/inventory.png) |
| **Goals** | | |
| ![Goals and daily reward](docs/screenshots/goals.png) | | |

## Play online

**▶ Play now: https://riesources.github.io/Nightclub-City-Revive/** (no install needed, works in any modern browser, on a computer or a phone)

## How to run it locally

**You need:** [Node.js](https://nodejs.org/) 18 or newer (20+ recommended) and a modern desktop browser (Chrome, Edge, Firefox or Safari).

1. Get the code, either way works:
   - **No git:** on GitHub click **Code → Download ZIP**, unzip it, and open a terminal inside the unzipped folder (e.g. `cd Nightclub-City-Revive-main`).
   - **With git:**
     ```bash
     git clone https://github.com/riesources/Nightclub-City-Revive.git
     cd Nightclub-City-Revive
     ```
2. Install dependencies (first time only):
   ```bash
   npm install
   ```
3. Start the game:
   ```bash
   npm run dev
   ```
4. Open **http://localhost:5173** in your browser.

To stop the game, press `Ctrl+C` in the terminal.

### Build a standalone copy

```bash
npm run build      # writes the game to dist/
npm run preview    # serves dist/ at http://localhost:4173
```

The `dist/` folder is plain static files. You can host it on any static web host, for example GitHub Pages or Netlify.

### How to play

- **Start the music:** click **Start** in the now-playing box (top left), the record button, or the **DJ** icon on the dock, then pick a mix. Click once anywhere first if your browser blocks sound.
- **Guests** pay a cover charge at the door, dance and buy drinks. Keep the **drink tube** (right) stocked: click **+** to restock.
- **Drop Bass** sends everyone to the bar. **Dedicate Song** lets you click a guest to cheer them up.
- **Decorate** (paint bucket): pick an item, then click a tile to buy it. `R` rotates, and `Esc` or right-click cancels. Click placed furniture to move or sell it.
- **THROW A PARTY!** (top right): pay to throw a party. Guests pour in while it runs; hit the guest goal shown on the button to win the reward.
- **Club name:** click it (top right) to rename your club.
- **Progress:** click your level badge or XP bar to see what you've unlocked and what's coming next.
- **Inventory:** click placed furniture and choose **Store** to keep it; place it again for free from the box tab in Decorate. **Clear Club** stores everything.
- **Rotate:** press `R` while placing, or tap **Rotate** in the bar or on a furniture card, to turn items through all four directions.
- **Goals:** click the trophy (top left) for goals and a daily cash reward. Your staff also earn a little while you are away.
- **Map:** buy and travel between clubs. DJ Alley, Main Street, Twilight Acropolis, Nashville, Neon Grid City and Gaslight District are open; each has its own look, decor and songs.
- Drag to pan, and scroll or pinch to zoom. Click any guest to see their card.

Your club saves automatically in your browser. Use **Settings** (gear icon) to export, import or reset your save.

### For developers

```bash
npm test           # unit tests (Vitest)
npm run typecheck  # TypeScript check
npm run smoke      # headless browser smoke test (run npm run build first)
```

## Built with

The game is written in **TypeScript** and runs in any modern web browser.

- **Game engine: Phaser 3.** This draws the isometric club, moves the guests around and handles mouse input.
- **Interface: HTML and CSS.** The panels, cards, buttons and HUD are ordinary web page elements laid over the game. The icons are SVG drawings written directly in the code.
- **Graphics: drawn in code.** There are no image files. Characters and furniture are made of shapes in TypeScript, drawn once on the browser's drawing canvas and then moved around by Phaser.
- **Music: the Web Audio API.** The browser's built-in sound system generates the drums, bass and chords live: 6 mixes (Club, Hip-Hop, Electronic, Pop, House, Latin) with 3 original tracks each.
- **Tools:**
  - Vite runs the development server and builds the finished game.
  - Vitest runs the unit tests.
  - Playwright runs the automated tests in a real browser.
  - Node.js and npm install and run all of these.

## What works

- The original-style HUD: portrait, level and XP, DJ quick buttons with timer, gold cash, POPULARITY/LUXURY badges, drink tube, now playing, and the character dock.
- Chibi guests who pay a $5 cover, dance, sit on sofas, stools and booths, queue at bars, buy drinks and tip, with a guest card showing Spent / Tip Rate / Happiness.
- DJ card with **Refresh Set / Drop Bass / Dedicate Song**. Club Mix, Hip-Hop, Electronic and Pop mixes, each with its own procedural music.
- Build band with furniture thumbnails, prices and luxury tooltips. Buy, move, rotate and sell.
- Workers panel with slots that unlock at levels 9/13/17/21. Switch workers between Bar Tender and **Bouncer**, set a bouncer's post, and watch him walk over and throw out **troublemakers** in his area, or use **Send Bouncer** for anyone outside it. Level-up screen. Dressing room with gender, dice, skin and head colours.
- Autosave with versioned migrations and corrupt-save recovery. Debug overlay.

- **Celebrities**: book original VIPs who visit, spend big, cheer up the crowd and go up on your celebrity wall.

- **Bartender modes** (Tricks for bigger tips, Speed for faster service) and **Drink Tanks** that raise your drink limit.

- **Progress screen**: click your level badge or XP bar to see your stats, what you've unlocked, and what each coming level brings.

- **Parties**: hit **THROW A PARTY!** (top right) for a rush of guests and sweeping party lights. Reach the guest goal before the timer ends to win cash and popularity.

- **Goals and daily rewards**: eight goals with growing cash rewards, and a daily reward that grows over a seven-day streak.

- **Away income**: a club with a DJ booth and a working bartender earns a little cash while you are away, for up to 8 hours. Parties and celebrity visits wait for you.

Not built yet: neighbors/friends bar, and three of the nine locations. See [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md).

## Layout

```
src/data/         catalogue, tuning (every uncertain value, labelled), progression, appearance options
src/domain/       pure game rules: economy, grid, bar, DJ, staff, progression, guest simulation, A*
src/persistence/  save repository, validation, migrations
src/render/       iso projection and procedural art
src/scenes/       Phaser club scene (reads domain state, never mutates it directly)
src/ui/           DOM HUD, panels, modals
tests/unit/       Vitest
scripts/smoke.mjs headless browser smoke test
docs/             audit, evidence, decisions, assets, test plan, build log, spec/ (original brief)
```

## Legal

This is a non-commercial preservation and fan project with no affiliation to Booyah or any rights holder. "Nightclub City" is used only to describe what is being reconstructed.
