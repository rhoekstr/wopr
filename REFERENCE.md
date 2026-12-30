# WOPR Game Selection — Reference

A mobile-first React app hosting five turn-based strategy games on a single menu, themed around WarGames (1983).

- **Live**: https://wopr.awrylabs.com
- **Repo**: https://github.com/rhoekstr/wopr
- **Stack**: React 18 + Vite 6, zero non-React dependencies

This document describes the project as built. It supersedes the original PRD.

---

## 1. Project layout

```
wopr/
├── .github/workflows/deploy.yml   # GitHub Actions → GitHub Pages
├── public/
│   ├── CNAME                       # contains "wopr.awrylabs.com"
│   ├── icon.svg                    # browser tab icon
│   ├── apple-touch-icon.png        # 180×180 home-screen icon, the tab icon with square corners
│   └── share.png                   # 1200×630 link-preview picture (the og: tags in index.html point at it)
├── src/
│   ├── games.jsx                   # all game logic + UI, shared shell, menu
│   ├── dab.js                      # Dots & Boxes rules and CPU player (no React)
│   ├── dab.worker.js               # runs that CPU player off the main thread
│   ├── globe.jsx                   # canvas globe renderer for the war game (no game rules)
│   ├── icons.jsx                   # animated SVG icons (game cards, setup bars, buttons, field manual)
│   ├── geo.js                      # generated coastline data (Natural Earth, public domain)
│   └── main.jsx                    # React entry; mounts <IconStyles /> and <GameRoom />; a crash shows a way back to the menu
├── index.html
├── package.json                    # React 18, Vite 6, no other deps
├── package-lock.json               # tracked for reproducible installs
├── vite.config.js                  # base: "/" (custom domain)
├── REFERENCE.md                    # this file
├── CLAUDE.md                       # agent guide: orientation, build, conventions
├── README.md
├── CONTRIBUTING.md                 # how to build, the conventions, what a pull request should say
└── .gitignore                      # ignores node_modules/, dist/, .claude/, .vscode/, .idea/, .DS_Store
```

Games stay in one module (`src/games.jsx`) on purpose: easy to grep, no cross-file plumbing. The globe is the exception. Its renderer knows nothing about the rules, and its coastline data is generated, so each has its own file. The icons are pure artwork with no game state, so they do too. Dots & Boxes' rules are separate because its CPU runs in a Web Worker, which can't load React components.

Editor-local config (`.claude/`, `.vscode/`, `.idea/`) is gitignored — keep your dev tooling preferences local.

## 2. Tech stack

| Field | Value |
|---|---|
| Framework | React 18 with hooks (`useState`, `useEffect`, `useLayoutEffect`, `useRef`, `useMemo`) |
| Build | Vite 6 + `@vitejs/plugin-react` |
| Styling | **Inline styles only** — no Tailwind, no CSS files, no CSS modules. The one exception is icon motion: `src/icons.jsx` generates its own keyframes (§4.7). `index.html` holds a few global rules inline styles can't express (hover, focus ring, touch behavior) |
| Rendering | SVG for the four board games, 2D canvas for the war game globe, HTML for menus and chrome |
| Dependencies | `react`, `react-dom` only — no game/animation libraries |
| TypeScript | Not used; plain JSX |
| Hosting | GitHub Pages via Actions, deploy from `dist/` |
| Domain | `wopr.awrylabs.com` via Cloudflare CNAME |

## 3. Component hierarchy

```
GameRoom (default export, root router)
├── Menu                        # 5 cards, navigates by setting screen state
├── TicTacToe   ({ onBack })
├── Connect4    ({ onBack })
├── DotsAndBoxes({ onBack })
├── GoGame      ({ onBack })
└── WOPR        ({ onBack })    # the big one
```

`GameRoom` keeps a single `screen` state (`"menu" | "ttt" | "c4" | "dab" | "go" | "wopr"`) and renders the matching component, passing `onBack` to return to the menu.

**Game links.** The screen follows the address, so each game can be linked to (the names are `GAME_LINKS` in `games.jsx`):

| Address | Opens |
|---|---|
| `/?game=tic-tac-toe` | Tic-Tac-Toe |
| `/?game=connect-four` | Connect Four |
| `/?game=dots-and-boxes` | Dots & Boxes |
| `/?game=go` | Go |
| `/?game=war` | Global Thermonuclear War |

A missing or unknown name opens the menu. Picking a game adds one history entry, so the browser's Back button returns to the menu; the "← Menu" button steps back over that same entry. Someone who arrives by a game link has no menu entry behind them: "← Menu" shows the menu in place, and Back leaves the site. A link opens a new game, not a saved one.

Every address shows the same preview picture and text. `index.html` has no `og:url` tag and adds its canonical link by script, so that sites building a link preview (which run no scripts) don't swap a game link for the home page. Don't add either back as a plain tag.

## 4. Shared design language

### 4.1 Responsive layout

Every screen works from a 320px phone to a desktop monitor, in either orientation, and re-flows live on rotation without losing the game.

- **`useLayout()`** returns `{ w, h, wide, short, tight }`. `wide` (at least 560px across and at least as wide as tall) is the only structural switch: side-by-side when true, stacked when false. `short` and `tight` only trim spacing and optional text. The menu is the exception: two columns at 560px or wider, in any orientation.
- **`GameShell`** frames the four board games. Stacked: top bar, setup, status, scores, board, actions. Wide: the board fills the left at full height and everything else sits in a side panel that scrolls if it must.
- **Boards have no fixed pixel size.** `BoardSvg` fills whatever space the shell has left and scales through its `viewBox`. Constants like `C4_CELL` are viewBox units, not screen pixels.
- The war game has its own frame (globe plus panel) built on the same `wide` switch. Its primary button is pinned, so it never scrolls out of reach.
- Heights use `100dvh`, and `safePad()` keeps content clear of notches and home indicators.
- Controls are at least 34px tall.

**Keyboard and screen readers.** Every cell, column, edge and point on the four boards gets its props from `tapTarget()`: Tab reaches it, Enter or Space plays it, and its label says what is there. Use it for any new board. The war game's canvas can't do this, so its panel carries the same actions (§9.1). Changing screens moves focus to the new screen's first button, and closing the ending card moves it to the board. `GameShell` reads out each move from its `heard` prop.

### 4.2 Typography

- Font: `'Courier New', monospace` everywhere
- Letter-spacing: 0.04em – 0.35em for headings/labels (gives a CRT-terminal feel)
- Game names are title case on the menu and uppercase in-game; labels are UPPERCASE WITH SPACING

### 4.3 Color palette per game

Each game has its own background and accent color so visual identity differentiates them at a glance:

| Game | BG | Accent |
|---|---|---|
| Menu | `#0a0a0a` | white text |
| TTT | `#0a0a0a` | `#4ade80` green |
| C4 | `#080c14` | `#ef4444` red / `#eab308` yellow |
| DaB | `#111009` | `#c8b89a` parchment |
| Go | `#1a1208` | `#8a7a40` gold (board: `#c8a96e` wood) |
| WOPR | `#000900` | `#00ff41` phosphor green |

Within WOPR, three extra 8-bit accent colors distinguish unit types (see §9.3).

### 4.4 Shared UI primitives (defined once, used across games)

- **`THEMES`** — per-game chrome colors. `dim` is the quietest text color allowed.
- **`TopBar`** — "← Menu", the awryLabs credit, and an optional help button.
- **`SegBar`** — segmented toggle for mode, difficulty, board size and side. Tapping the option already selected does nothing, so it can't wipe a game.
- **`SetupBars`** — the mode and difficulty `SegBar`s every game starts with.
- **`GameOver`** — the end-of-game card (§4.8).
- **`NewGameButton`** — an `ActionButton` whose icon turns once the game is `over`.
- **`ActionButton`**, **`Scoreboard`**, **`BoardSvg`**, **`GameShell`**, **`tapTarget`**.
- **`MODES`, `MODE_LABELS`, `PLAYER_LABELS`, `DIFFICULTIES`, `DIFF_LABELS`, `DIFF_COLORS`** — shared constants.

### 4.5 Stable config layout

A `SegBar` that doesn't apply (difficulty in vs-Human mode, for example) is passed `hidden`, which keeps its height. The board never jumps when modes change.

### 4.6 Win/turn message grammar

In vs CPU the human is **PLAYER** (not "YOU") and the opponent CPU, so messages read naturally: "PLAYER wins!". vs Human uses P1/P2; CPU vs CPU uses CPU 1/CPU 2. All of them come from `PLAYER_LABELS`.

### 4.7 Animated icons (`src/icons.jsx`)

Same approach as the project cards on awrylabs.com: small SVGs that act out a scene with CSS keyframes. No libraries, no timers, no re-renders.

- **`GameIcon`** plays a real game in each game's own colors: a tic-tac-toe fork, a Connect Four diagonal, a chain of boxes, a captured Go stone, a missile exchange over the pole. Keep the moves legal if you change one.
- **The drawn picture is the finished one.** `scene()` fades it out, replays it and ends where it began, so loops have no seam and an icon that stops always stops complete.
- **Reduced motion:** every keyframe sits inside one `prefers-reduced-motion: no-preference` block. Without it, the icons are simply still.
- **Motion yields to play.** Menu icons loop. Beside a board, the icon plays once and rests, then loops between games. The selected option in a `SegBar` moves for a few seconds, then stops.
- **Control icons** (`ModeIcon`, `LevelIcon`, `ReplayIcon`, `TrefoilIcon`, `Thinking`, `Cursor`) use the button's text color. All icons are `aria-hidden`; the label beside them does the talking.
- **`UnitIcon`** animates the field manual's units, using the globe's `UNIT_SHAPES`.
- The `MINI_*` outlines in the war icon were projected from `geo.js`. Don't hand-edit them.

### 4.8 Endings

Every game ends the same way, through `GameOver`:

1. The winning move lands and gets `GAME_OVER_DELAY` (900ms) on its own: a line through three in a row, blinking discs, marked territory.
2. A card covers the board with the winner's own piece (`Emblem`), who won, by how much, and **Play Again**. **See Board** puts it away to study the position.
3. The status line stays filled with the winner's color until the next game, and screen readers hear it.

Rays and confetti appear when a person wins, or either CPU in CPU vs CPU. Losing to the CPU or drawing gets a plain card. In the war game, only a peace with no casualties gets them.

A board game passes its ending to `GameShell` as `result`: `{ pieces, title, detail, color, celebrate }`, or a falsy value while play continues.

## 5. Tic-Tac-Toe

Standard 3×3. Three modes: vs CPU, vs Human (pass-and-play), CPU vs CPU.

**AI levels:**
- **Easy** — 90% random plays; rarely takes wins or blocks.
- **Medium** — Always wins-in-1 and blocks losing-in-1. Otherwise half the time centre then corners, half the time random.
- **Hard** — Same wins and blocks, then always centre, then corners, then a random edge.
- **Impossible** — Full minimax; never loses.

Score tally per side persists across games until mode changes. The winning line is highlighted. In vs CPU the first move alternates each game; in the other modes X starts.

Function namespace: `ttt*` (`tttCheckWinner`, `tttGetCpuMove`, `tttMinimax`).

## 6. Connect Four

Standard 7×6 vertical drop. Animated piece drop with quadratic easing.

**AI levels** (immediate win or block first, then a depth-N win/draw/loss minimax with early exit and a per-move memo of positions already searched):
- **Easy** — 50% random move, 50% depth-2.
- **Medium** — depth-4.
- **Hard** — depth-6.
- **Impossible** — depth-8.

Move ordering: center column first (`[3,2,4,1,5,0,6]`) — faster cutoffs.

A falling piece only lands on the board it was dropped on: resetting, changing mode or leaving cancels the drop.

The AI prefers any non-losing move; if it can see a forced win it always plays one. Among equals it picks the highest leaf-counted win rate (random tiebreak). This avoids both blunders and overly drawish play.

Function namespace: `c4*` (`c4Apply`, `c4GetBestCol`, `c4Evaluate`).

## 7. Dots & Boxes

Classic Lucas (1889) game. Three board sizes (4×4, 6×6, 8×8). Three modes.

**State** (`dab_makeState`):
- `h[r][c]` — N+1 rows × N cols of horizontal edges, each `false` or the player who drew it
- `v[r][c]` — N rows × N+1 cols of vertical edges, likewise
- `boxes[r][c]` — owner of each box (`null | "P1" | "P2"`)
- `turn`, `scores`, `done`, `lastMove`

A box closes when all four edges are placed. Closing a box gives the player a free turn (they go again).

Drawn edges are thick, solid and keep their player's color; the latest has a white core. Open edges are thin and dotted, so the two never look alike.

**AI levels:**
- **Easy** — 50% random, 50% takes any closing move.
- **Medium** — Classify moves into wins / safe / risky (don't give opponent a chain). Plays wins, then safe randomly, then least-bad heuristic risky.
- **Hard / Impossible** — Iterative deepening alpha-beta minimax with a heuristic evaluator. Time budget: 3000ms / 6000ms respectively. Heuristic: score difference × 100 + chain-prediction penalties + early-game centrality.

The rules and AI live in `src/dab.js`. The CPU thinks in a Web Worker (`src/dab.worker.js`), so the screen stays live and leaving or resetting stops it at once. The time budget is checked at every position searched, and the deepest search that finished decides the move. A browser that can't start the worker runs the same AI on the page.

Function namespace: `dab_*` (`dab_apply`, `dab_minimax`, `dab_classify`).

## 8. Go (囲棋)

Three board sizes (5×5, 7×7, 9×9). Three difficulty levels (Easy / Medium / Hard — no Impossible).

**Rules engine** (`go_*`):
- Stones are placed on intersections, not in cells.
- Captures: a group with no liberties is removed.
- Suicide: placing a stone whose own group would have no liberties is illegal (unless it captures).
- Ko: a board position cannot exactly recur. Tracked via a `Set<boardKey>` in component state.
- Game ends after two consecutive passes.

**Scoring** (Chinese rules, simplified): stones + enclosed-territory regions. White receives a 6.5 komi. When the game ends, `territory` marks each enclosed point for the side that holds it.

**AI**:
- **Easy** — Random legal move that isn't self-atari or own-territory fill.
- **Medium** — Captures > atari escapes > top-3 heuristic-ranked safe moves.
- **Hard** — Best capture (max stones taken) > one of the top-2 atari escapes > one of the top-2 ranked moves. Heuristic combines centrality, group liberties, and territory estimate.

The AI passes when there are no captures available, the board has enough stones (N×2 minimum), and all empty regions are cleanly territorial (only touching one color). It also passes when every move left would waste a stone or fill its own territory.

Pass ignores taps within 400ms of the last move, so a double-tap can't end a two-player game.

During play the scoreboard shows the stones each side has captured. They don't affect the score.

Function namespace: `go_*` (`go_tryPlace`, `go_scoreBoard`, `go_getCpuMove`).

## 9. Global Thermonuclear War (WOPR)

The most mechanically rich game. WarGames-themed CRT-green aesthetic. Models the nuclear triad with strategic AI personalities, a phase machine, and a peaceful end condition.

### 9.1 The globe

`src/globe.jsx` draws a rotating perspective globe on a 2D canvas with no libraries. It takes sites, arcs and strikes as `{ lat, lon }` data and reports taps back. All rules stay in `games.jsx`.

- **Geometry**: `src/geo.js`, from Natural Earth 1:110m (public domain), dissolved into the USA, the 1983 USSR (all fifteen republics) and everything else.
- **Projection**: camera at `CAM_D` = 3.4 earth radii, so the limb is at z = 1/`CAM_D`. Outlines that cross the horizon are pulled onto the limb before filling.
- **Flights** follow great circles lifted off the surface, with a ground shadow. Most cross the Arctic, as real ones would.
- **Camera**: flies to your own country to pick a launcher, across to the enemy to pick a target, and to a view over the pole (both countries visible) for intercepts and strikes. USA / GLOBE / USSR buttons override it. Drag turns it, pinch or wheel zooms.
- **Taps** pick the nearest eligible marker within 18px (mouse) or 28px (touch), so crowded cities stay usable.
- **Strikes** play for about 4–8 seconds, longest when bombers or subs are involved. SKIP jumps to the result. The look started from the WOPR animation on awrylabs.com.
  - **Missiles**: trail and warhead, interceptors climbing to meet it, then a burst in the air or two shockwaves along the ground.
  - **Bombers** fly the whole way as aircraft. Over the last fifth of the run, guns near the target put up tracers and flak (`makeFlak`). Then the bomb lands and they fly on, or they go down trailing smoke.
  - **Submarines** circle a patrol station in the open ocean (`patrolSpot`, a loop about 5° across every 48 seconds) until they're ordered to fire. Then they sail to a firing point off the enemy coast, then launch (`makeVoyage`). Each patrol zone has a `route` of sea waypoints in `WOPR_SUB_ZONES`, so nothing cuts across land (the Turkish straits are too narrow for this map to show). **This is for show**: ranges and intercept odds use the centre of the patrol station, where the order was given. A sub that has fired stays at its firing point.
- **Silhouettes** live in `UNIT_SHAPES` and are shared by the globe and the panel's glyphs.
- **`prefers-reduced-motion`** turns off spin, sway, camera flights and the strike sequence, including the intro's looping one.
- The canvas is not reachable by keyboard or screen reader, so **every action also exists as a button in the panel**. Keep it that way.

### 9.2 Triad units

Each side has THREE distinct platform types. Counts AND positions are **randomized per game per side**:

| Platform | Count/side | Position | Missiles each | Targetable? | Interceptable? | Per-round limit |
|---|---|---|---|---|---|---|
| Silo (ICBM) | 5–8 | random subset of the real 1983 ICBM bases (9 USA, 14 USSR) | 2 | YES (a hit silo can't fire, even that round) | YES | up to 2 missiles |
| SSBN (sub) | 1–3 | random station in an open-ocean patrol zone | 2 | NO | YES | up to 2 missiles |
| Bomber | 2–4 | random subset of real bomber bases (11 USA, 7 USSR), skipping any within 150 km of a silo in play | 1 | NO | NO | 1 sortie |

**Cities (§9.4) and arsenals are those of 1983**, the year of WarGames and of the USSR on the map:

- **USA silos** are all nine bases still on alert that year: six Minuteman wings and the last three Titan II wings (Davis-Monthan, McConnell, Little Rock).
- **USSR silos** are fourteen of its silo-based missile divisions, including those in Ukraine and Kazakhstan.
- **Bombers** are named for the base and what flew from it, such as LORING B-52 or DOLON TU-95.
- **Sub zones** are the North Atlantic, Mediterranean and North Pacific for the USA; Mid-Atlantic, Sargasso Sea and East Pacific for the USSR. Real patrol areas were secret, so these are plausible waters, not records.

Subs start far closer to the enemy than silos do, so their missiles are the hardest to stop (about 40–45% per interceptor, against about 60% for a silo's). Because positions vary, **distances vary per game**, and so do the distance-based odds below.

Each side starts with 14 to 26 missiles and sorties. After firing, a source is `launched: true` and out for the rest of the game.

The randomization makes every game's arsenal and distances different. Both arsenals are visible from the start.

### 9.3 Color codes (8-bit palette)

Distinct colors for at-a-glance unit identification regardless of side:

- **Cities and SSBNs**: side color — green (USA `#00ff41`) or pink (USSR `#ff66aa`)
- **Silos**: orange `#ff8c00` (everyone)
- **Bombers**: gold `#ffdd00` (everyone)
- **Destroyed**: red `#ff3030` overlay/marker
- **Selected**: hot phosphor `#00ff41` glow ring

USSR cities are deliberately PINK rather than amber to avoid clashing with silo orange.

### 9.4 Cities

The ten largest of 1983 on each side, under the names they had then (Leningrad, Kiev, Gorky, Sverdlovsk), at real lat/lon. Each starts with:
- `alive: true`
- `interceptors`: **randomized per city per side** — 1 (25%), 2 (50%), or 3 (25%). 2 is most common.
- `casualties: 0` (only set when destroyed)
- `bias`: a random `1 ± 30%` perturbation, used by the AI for target ranking. Different each game; never shown.

Population (in millions, city proper; Baku's includes its suburbs, as Soviet lists did) is preset, close to the early-1980s official figures, and shown as casualty estimates when destroyed.

The total interceptor budget per side (sum of all cities' counts at game start, ~10–30) is stored on `state.{side}.maxInterceptors` and used by the per-round cap formula.

### 9.5 Regions

USA cities/silos are tagged `west | central | south | east`. USSR `west | central | south | east`. Region matters for intercept chance (§9.10).

### 9.6 Mode + side selection

The intro screen uses the shared `SegBar` toggles plus one for your side:

- **vs CPU** — human plays USA or USSR (toggle); CPU plays the other.
- **vs Human** — both sides human (pass-and-play).
- **CPU vs CPU** — watchable simulation; both sides AI.

Internally, the UI selection is resolved via `wopr_resolveModes(uiMode, difficulty, humanSide)` into per-side `usMode` / `ruMode` strings (`"human"` or a difficulty level).

### 9.7 CPU personalities

When a side is CPU-controlled, it gets one of six personalities at game start (re-rolled each new game):

| Personality | Base launch rate | Pass rate | Target priority | Intercept stacking |
|---|---|---|---|---|
| firstStrike | 0.95 | 0.05 | each missile: 50% an unfired silo, otherwise highest population × bias | low |
| populationStrike | 0.65 | 0.10 | highest population × bias | medium |
| decapitation | 0.70 | 0.15 | silos exclusively until exhausted | medium |
| defenseHeavy | 0.30 | 0.30 | highest population × bias | max stack |
| deescalatory | 0.10 | 0.60 | lowest population × bias | high stack |
| erratic | random | random | random | random |

Difficulty multiplies the personality's base rates with noise:
- **Easy** — 0.7×–1.3× noise, 25% chance of an obvious mistake (target a destroyed city, etc.)
- **Medium** — 0.85×–1.15× noise
- **Hard / Impossible** — full base rate, no degradation

Pass probability rises when the opponent passed last round (×2.5 to 4 by personality) and when more than half of its own cities are destroyed (×1.4), then gets ±20% noise. Losing more than half its cities also raises launch rate ×1.3, except for deescalatory.

### 9.8 Phase machine

Each round runs through five phases:

1. `us_launch` — USA picks targets (CPU or human)
2. `ru_launch` — USSR picks targets (blind to USA's choices: the log says only that USA's orders are sealed, then reports both sides together)
3. `us_intercept` — USA assigns interceptors against incoming USSR missiles
4. `ru_intercept` — USSR assigns interceptors against incoming USA missiles
5. `resolve` — roll every shot, settle silo hits, play out strikes and casualties, adjust DEFCON, check end conditions (§9.11)

`intro` is the pre-game mode screen. `gameover` is the terminal state.

A `useEffect` watches `state.phase` and the per-side modes; if the active side is a CPU, after a short delay (1.3s in CPU vs CPU, 0.7s otherwise) it auto-picks launches/intercepts and advances the phase.

The primary button ignores taps for 400ms after a phase change. It is the same button in every phase, so a double-tap would otherwise confirm the next one too.

### 9.9 Launch UI

1. Pick a loaded launcher on the globe or in the panel. The camera swings to the enemy.
2. Pick targets: any living enemy city, or a silo that hasn't fired.
3. The launcher stays selected until it's empty (2 missiles per silo or sub, 1 sortie per bomber), then the next loaded one takes over.
4. Orders are listed with distances and can be cancelled one by one. The list also shows how many interceptors the salvo leaves for this round.
5. Press LAUNCH, or HOLD FIRE to pass.

### 9.10 Intercept UI

Incoming missiles appear mid-flight as numbered badges, and as rows in the panel with target, origin and combined stop chance.

- Tap a missile (or +) to add an interceptor. It comes from the target's own region when possible, which has the best odds. Tap one of your cities first, on the globe or in the panel, to choose the source yourself.
- Up to 3 interceptors per missile.
- **Bombers can't be intercepted.** They are listed but can't be assigned.

**Intercept chance**: scales with travel distance. Closer launches give defenders less reaction time and are harder to intercept; cross-continental missiles are easier to track and intercept. Same-region defenders get a small bonus (better posture).

```
distNorm   = clamp(0..1, (great-circle km − 6500) / 7000)
chance     = 0.40 + 0.50 × distNorm + 0.05 × sameRegion
```

In play this is roughly **40% to 80%**, because the longest shot on the map is about 11,800 km. Multiple interceptors stack: N independent rolls give a combined stop chance of `1 − (1 − p)^N`.

**Intercept cap**: `max(0, sideMax − own_launches × 3)` per round, where `sideMax` is this side's total starting interceptors. Heavy offense buys lighter defense. The panel shows the smaller of this cap and what your living cities still hold (`wopr_usableInterceptors`).

**Auto-assign**: `AUTO ×1` / `AUTO ×2` fill in a plan, biggest cities first, until the cap. Missiles aimed at cities already destroyed are skipped, by AUTO and by the CPU. CLEAR empties it.

### 9.11 Resolve step

Order of operations in `wopr_resolveRound`:

1. **Every shot is rolled.** Each interceptor assigned to a missile rolls its `chance` until one stops it. Bombers roll once against air defense (`0.75 − 0.40 × distNorm`, about 45%–75% get through; farther targets mean more time over hostile airspace).
2. **Silos** (`wopr_silosHit`). A silo is destroyed only by a shot that gets through, and **a silo that is hit fires nothing that round**. Its missiles never leave, so they hit nothing and cost the defender no interceptors. When silos on both sides target each other, a coin flip decides whose missiles land first.
3. **Everything that got off the ground plays out.** Interceptors used are spent, launchers are flagged `launched: true`, and shots that get through destroy cities (50–90% population casualties).
4. **DEFCON adjustment** — see §9.12.
5. **Clear queues.**
6. **End condition check** — see §9.13. If the game goes on, the round number goes up.

`wopr_resolveRound` also records each shot that flew and its outcome (`hit`, `intercepted`, `shotdown`) in `state.strikes`. The UI resolves the round first, animates from that record with shots at silos going first, then commits the new state.

**Known quirk**: CPU sides can waste interceptors on bombers.

### 9.12 DEFCON

Real-world semantics: 5 is peacetime, 1 is nuclear war.

- Games start at **DEFCON 3**.
- A round with any launch lowers it by 1 (floor 1).
- A round with no launches raises it by 1. Reaching **5** ends the game in peace.

The bar fills as tension rises: green at 3 and above, amber at 2, red at 1.

### 9.13 End conditions

In priority order. Each sets `state.outcome` (`kind`, `title`, `quote`), declared over the globe (§4.8) with both sides' surviving cities and dead.

1. **Both sides annihilated** → mutual annihilation.
2. **One side annihilated** → the other side wins, for what that's worth.
3. **All launchers expended** on both sides → stalemate.
4. **DEFCON 5** → peace, the most common ending between CPUs.

### 9.14 Help modal

A "?" button in the top bar opens a Field Manual, with animated unit icons, covering THE GLOBE, UNITS, EACH ROUND, INTERCEPTS and ENDINGS. It is a native `<dialog>`, so focus stays inside it. Close it with the Close button, Escape, or a click outside.

### 9.15 Balance numbers (CPU vs CPU on Hard, 20,000 games)

| Ending | Share |
|---|---|
| Peace (DEFCON 5) | 49% |
| One side wins | 22% (USA 11%, USSR 11%) |
| Mutual annihilation | 4% |
| Stalemate | 25% |

Average game: 5.6 rounds, 16M casualties across both sides, 5.5 of 10 US cities surviving. Before hit silos lost their missiles, 31% of games had a winner and 15% were stalemates: silencing silos means fewer warheads arrive.

### 9.16 WOPR namespace

All WOPR functions and constants are prefixed `wopr_*` (lowercase) or `WOPR_*` (uppercase) to avoid collisions with other games' code in the single-file architecture.

## 10. Build & dev

```bash
npm install          # one-time setup
npm run dev          # localhost:5173, hot reload
npm run build        # writes dist/
npm run preview      # serves dist/ locally
```

Pushes to `main` trigger `.github/workflows/deploy.yml`, which builds and publishes via GitHub Pages. Hosting/DNS specifics aren't part of this app and aren't documented here — see GitHub's Pages docs if you fork and want to deploy your own copy.

## 11. Accepted limitations / future work

- **Typewriter effect on end-state quotes** — quotes appear all at once; would feel more WarGames-y per character.
- **GTW replay** — per-city `bias` is randomized but not seeded for replay determinism.
- **Sound effects / music** — not in scope.
- **Persistence** — no localStorage; each visit is fresh.
- **Online multiplayer** — out of scope; vs-Human is pass-and-play only.

## 12. Finding your way around `src/games.jsx`

In order: shared constants and shell, Tic-Tac-Toe, Connect Four, Dots & Boxes, Go, the war game (data, helpers, CPU, resolution, UI), then the menu and router.

Quick navigation:

```bash
grep -nE "^// ═══" src/games.jsx        # major game sections
grep -nE "^// ── " src/games.jsx         # WOPR sub-sections
grep -nE "^function " src/games.jsx      # all functions
grep -n "^const WOPR_" src/games.jsx     # WOPR constants
```
