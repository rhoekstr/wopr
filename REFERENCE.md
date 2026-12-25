# WOPR Game Selection — Reference

A mobile-first React app hosting five turn-based strategy games on a single menu, themed around WarGames (1983).

- **Live**: https://wopr.awrylabs.com
- **Repo**: https://github.com/rhoekstr/wopr
- **Stack**: React 18 + Vite 5, zero non-React dependencies

This document describes the project as built. It supersedes the original PRD.

---

## 1. Project layout

```
wopr/
├── .github/workflows/deploy.yml   # GitHub Actions → GitHub Pages
├── public/
│   └── CNAME                       # contains "wopr.awrylabs.com"
├── src/
│   ├── games.jsx                   # all game logic + UI, shared shell, menu
│   ├── globe.jsx                   # canvas globe renderer for the war game (no game rules)
│   ├── geo.js                      # generated coastline data (Natural Earth, public domain)
│   └── main.jsx                    # React entry; mounts <GameRoom />
├── index.html
├── package.json                    # React 18, Vite 5, no other deps
├── package-lock.json               # tracked for reproducible installs
├── vite.config.js                  # base: "/" (custom domain)
├── REFERENCE.md                    # this file
├── README.md
└── .gitignore                      # ignores node_modules/, dist/, .claude/, .vscode/, .idea/, .DS_Store
```

Games stay in one module (`src/games.jsx`) on purpose: easy to grep, no cross-file plumbing. The globe is the exception. Its renderer knows nothing about the rules, and its coastline data is generated, so each has its own file.

Editor-local config (`.claude/`, `.vscode/`, `.idea/`) is gitignored — keep your dev tooling preferences local.

## 2. Tech stack

| Field | Value |
|---|---|
| Framework | React 18 with hooks (`useState`, `useEffect`, `useRef`, `useMemo`) |
| Build | Vite 5 + `@vitejs/plugin-react` |
| Styling | **Inline styles only** — no Tailwind, no CSS files, no CSS modules. `index.html` holds a few global rules inline styles can't express (hover, focus ring, touch behavior) |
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

## 4. Shared design language

### 4.1 Responsive layout

Every screen works from a 320px phone to a desktop monitor, in either orientation, and re-flows live on rotation without losing the game.

- **`useLayout()`** returns `{ w, h, wide, short, tight }`. `wide` (at least 560px across and at least as wide as tall) is the only structural switch: side-by-side when true, stacked when false. `short` and `tight` only trim spacing and optional text.
- **`GameShell`** frames the four board games. Stacked: top bar, setup, status, scores, board, actions. Wide: the board fills the left at full height and everything else sits in a side panel that scrolls if it must.
- **Boards have no fixed pixel size.** `BoardSvg` fills whatever space the shell has left and scales through its `viewBox`. Constants like `C4_CELL` are viewBox units, not screen pixels.
- The war game has its own frame (globe plus panel) built on the same `wide` switch. Its primary button is pinned, so it never scrolls out of reach.
- Heights use `100dvh`, and `safePad()` keeps content clear of notches and home indicators.
- Controls are at least 34px tall.

### 4.2 Typography

- Font: `'Courier New', monospace` everywhere
- Letter-spacing: 0.1em – 0.5em for headings/labels (gives a CRT-terminal feel)
- Title case for game names; UPPERCASE WITH SPACING for labels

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

Within WOPR, four extra 8-bit accent colors distinguish unit types (see §9.3).

### 4.4 Shared UI primitives (defined once, used across games)

- **`THEMES`** — per-game chrome colors. `dim` is the quietest text color allowed.
- **`TopBar`** — "← Menu", the awryLabs credit, and an optional help button.
- **`SegBar`** — segmented toggle for mode, difficulty, board size and side.
- **`ActionButton`**, **`Scoreboard`**, **`BoardSvg`**, **`GameShell`**.
- **`MODES`, `MODE_LABELS`, `DIFFICULTIES`, `DIFF_LABELS`, `DIFF_COLORS`** — shared constants.

### 4.5 Stable config layout

A `SegBar` that doesn't apply (difficulty in vs-Human mode, for example) is passed `hidden`, which keeps its height. The board never jumps when modes change.

### 4.6 Win/turn message grammar

The human player is labeled **PLAYER** (not "YOU") so all generated messages read naturally: "PLAYER's turn", "PLAYER wins!", "PLAYER goes first". This is consistent across all four non-WOPR games.

## 5. Tic-Tac-Toe

Standard 3×3. Three modes: vs CPU, vs Human (pass-and-play), CPU vs CPU.

**AI levels:**
- **Easy** — 90% random plays; rarely takes wins or blocks.
- **Medium** — Always wins-in-1, blocks losing-in-1, then heuristic centre→corners→random.
- **Hard** — Same as Medium with no random fallback.
- **Impossible** — Full minimax; never loses.

Score tally per side persists across games until mode changes. Win flashes the winning line; the player who didn't go first last game goes first next game.

Function namespace: `ttt*` (`tttCheckWinner`, `tttGetCpuMove`, `tttMinimax`).

## 6. Connect Four

Standard 7×6 vertical drop. Animated piece drop with quadratic easing.

**AI levels** (depth-N alpha-beta with center-first move ordering):
- **Easy** — 50% random move, 50% depth-2.
- **Medium** — depth-4.
- **Hard** — depth-6.
- **Impossible** — depth-8.

Move ordering: center column first (`[3,2,4,1,5,0,6]`) — faster cutoffs.

The AI prefers any non-losing move; among non-losers it picks the one with the highest leaf-counted win rate (random tiebreak). This avoids both blunders and overly drawish play.

Function namespace: `c4*` (`c4Apply`, `c4GetBestCol`, `c4Evaluate`).

## 7. Dots & Boxes

Classic Lucas (1889) game. Three board sizes (4×4, 6×6, 8×8). Three modes.

**State** (`dab_makeState`):
- `h[r][c]` — N+1 rows × N cols of horizontal edges
- `v[r][c]` — N rows × N+1 cols of vertical edges
- `boxes[r][c]` — owner of each box (`null | "P1" | "P2"`)
- `turn`, `scores`, `done`, `lastMove`

A box closes when all four edges are placed. Closing a box gives the player a free turn (they go again).

**AI levels:**
- **Easy** — 50% random, 50% takes any closing move.
- **Medium** — Classify moves into wins / safe / risky (don't give opponent a chain). Plays wins, then safe randomly, then least-bad heuristic risky.
- **Hard / Impossible** — Iterative deepening alpha-beta minimax with a heuristic evaluator. Time budget: 3000ms / 6000ms respectively. Heuristic: score difference × 100 + chain-prediction penalties + early-game centrality.

Note: Hard/Impossible AI blocks the main thread during its budget — a "Thinking…" indicator appears in the UI. A Web Worker would fix this; deferred as accepted limitation given the small budget.

Function namespace: `dab_*` (`dab_apply`, `dab_minimax`, `dab_classify`).

## 8. Go (囲棋)

Three board sizes (5×5, 7×7, 9×9). Three difficulty levels (Easy / Medium / Hard — no Impossible).

**Rules engine** (`go_*`):
- Stones are placed on intersections, not in cells.
- Captures: a group with no liberties is removed.
- Suicide: placing a stone whose own group would have no liberties is illegal (unless it captures).
- Ko: a board position cannot exactly recur. Tracked via a `Set<boardKey>` in component state.
- Game ends after two consecutive passes.

**Scoring** (Chinese rules, simplified): stones + enclosed-territory regions. White receives a 6.5 komi.

**AI**:
- **Easy** — Random legal move that isn't self-atari or own-territory fill.
- **Medium** — Captures > atari escapes > top-3 heuristic-ranked safe moves.
- **Hard** — Best capture (max stones taken) > best atari escape > top-2 ranked moves. Heuristic combines centrality, group liberties, and territory estimate.

The AI passes when there are no captures available, the board has enough stones (N×2 minimum), and all empty regions are cleanly territorial (only touching one color).

**Known minor display bug**: the per-side captures display shows the OWN color's prisoners taken by the opponent, when convention is to show prisoners taken BY each player. Low-impact; deferred.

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
- **Strikes** play for about 4–6 seconds: trail and warhead, interceptors climbing to meet it, then a burst in the air or two shockwaves along the ground. The look comes from the WOPR animation on awrylabs.com. SKIP jumps to the result.
- **`prefers-reduced-motion`** turns off spin, sway, camera flights and the strike sequence.
- The canvas is not reachable by keyboard or screen reader, so **every action also exists as a button in the panel**. Keep it that way.

### 9.2 Triad units

Each side has THREE distinct platform types. Counts AND positions are **randomized per game per side**:

| Platform | Count/side | Position | Missiles each | Targetable? | Interceptable? | Per-round limit |
|---|---|---|---|---|---|---|
| Silo (ICBM) | 5–8 | random subset of real-world ICBM bases | 2 | YES (preemptive strike disables) | YES | up to 2 missiles |
| SSBN (sub) | 1–3 | random point in a named patrol zone | 2 | NO | YES | up to 2 missiles |
| Bomber | 2–4 | random inland base, clear of other sites | 1 | NO | NO | 1 sortie |

Sub zones: Pacific, Atlantic and Gulf for the USA; Barents Sea (Northern Fleet), Sea of Okhotsk (Pacific Fleet) and Black Sea for the USSR. Because positions vary, **distances vary per game**, and so do the distance-based odds below.

Total launches per side per game varies from ~10 (minimal arsenal) to ~28 (full arsenal). After firing, a source is `launched: true` and out for the rest of the game.

The randomization represents intelligence uncertainty — recon early to learn what arsenal you face this game.

### 9.3 Color codes (8-bit palette)

Distinct colors for at-a-glance unit identification regardless of side:

- **Cities**: side color — green (USA `#00ff41`) or pink (USSR `#ff66aa`)
- **Silos**: orange `#ff8c00` (everyone)
- **SSBNs**: blue `#3aa0ff` (everyone)
- **Bombers**: gold `#ffdd00` (everyone)
- **Destroyed**: red `#ff3030` overlay/marker
- **Selected**: hot phosphor `#00ff41` glow ring

USSR cities are deliberately PINK rather than amber to avoid clashing with silo orange.

### 9.4 Cities

10 per side at approximate real lat/lon. Each starts with:
- `alive: true`
- `interceptors`: **randomized per city per side** — 1 (25%), 2 (50%), or 3 (25%). 2 is most common.
- `casualties: 0` (only set when destroyed)
- `bias`: a random `1 ± 30%` perturbation, used by the AI for target ranking. Different each game; never shown.

Population (in millions) is preset and shown as casualty estimates when destroyed.

The total interceptor budget per side (sum of all cities' counts at game start, ~10–30) is stored on `state.{side}.maxInterceptors` and used by the per-round cap formula.

### 9.5 Regions

USA cities/silos are tagged `west | central | south | east`. USSR `west | central | east`. Region matters for intercept chance (§9.10).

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
| firstStrike | 0.95 | 0.05 | silos first, then population | low |
| populationStrike | 0.65 | 0.10 | highest population × bias | medium |
| decapitation | 0.70 | 0.15 | silos exclusively until exhausted | medium |
| defenseHeavy | 0.30 | 0.30 | convenient | max stack |
| deescalatory | 0.10 | 0.60 | low-population cities only | high stack |
| erratic | random | random | random | random |

Difficulty multiplies the personality's base rates with noise:
- **Easy** — 0.7×–1.3× noise, 25% chance of an obvious mistake (target a destroyed city, etc.)
- **Medium** — 0.85×–1.15× noise
- **Hard / Impossible** — full base rate, no degradation

Pass probability rises sharply when the opponent passes (×2.5–4 depending on personality), and when own cities have taken >50% casualties (×1.4 across all personalities). 20% noise is layered on every decision so CPU behavior never feels mechanical.

### 9.8 Phase machine

Each round runs through five phases:

1. `us_launch` — USA picks targets (CPU or human)
2. `ru_launch` — USSR picks targets (blind to USA's choices)
3. `us_intercept` — USA assigns interceptors against incoming USSR missiles
4. `ru_intercept` — USSR assigns interceptors against incoming USA missiles
5. `resolve` — apply silo preemption, intercepts, strikes, casualties, mark fired sources, adjust DEFCON, check end conditions

`intro` is the pre-game mode screen. `gameover` is the terminal state.

A `useEffect` watches `state.phase` and the per-side modes; if the active side is a CPU, after a short delay (1.3s in CPU vs CPU, 0.7s otherwise) it auto-picks launches/intercepts and advances the phase.

### 9.9 Launch UI

1. Pick a loaded launcher on the globe or in the panel. The camera swings to the enemy.
2. Pick targets: any living enemy city, or a silo that hasn't fired.
3. The launcher stays selected until it's empty (2 missiles per silo or sub, 1 sortie per bomber), then the next loaded one takes over.
4. Orders are listed with distances and can be cancelled one by one. The list also shows how many interceptors the salvo leaves for this round.
5. Press LAUNCH, or HOLD FIRE to pass.

### 9.10 Intercept UI

Incoming missiles appear mid-flight as numbered badges, and as rows in the panel with target, origin and combined stop chance.

- Tap a missile (or +) to add an interceptor. It comes from the target's own region when possible, which has the best odds. Tap one of your cities first to choose the source yourself.
- Up to 3 interceptors per missile.
- **Bombers can't be intercepted.** They are listed but can't be assigned.

**Intercept chance**: scales with travel distance. Closer launches give defenders less reaction time and are harder to intercept; cross-continental missiles are easier to track and intercept. Same-region defenders get a small bonus (better posture).

```
distNorm   = clamp(0..1, (great-circle km − 6500) / 7000)
chance     = clamp(0.30..0.95, 0.40 + 0.50 × distNorm + 0.05 × sameRegion)
```

Range is roughly **40% to 95%** (a 30% floor exists but isn't reached). Multiple interceptors stack — N independent rolls compound to `1 − (1 − p)^N` survival.

**Intercept cap**: `max(0, sideMax − own_launches × 3)` per round, where `sideMax` is this side's total starting interceptors. Heavy offense buys lighter defense.

**Auto-assign**: `AUTO ×1` / `AUTO ×2` fill in a plan, biggest cities first, until the cap. CLEAR empties it.

### 9.11 Resolve step

Order of operations in `wopr_resolveRound`:

1. **Silo preemption**: any silo struck by an incoming missile is destroyed BEFORE its missiles count as launched. (If you hit Moscow's silo in time, those 2 ICBMs never fire.)
2. **Intercepts**: each assigned interceptor rolls its `chance`. Successful blocks are tracked in a `Set<missileIdx>`.
3. **Strikes resolve**:
   - Missiles in `blocked` are skipped.
   - Bomber sorties roll an independent **distance-based AAA reach check** (~30%–85%; closer targets reach more reliably, farther targets spend more time over hostile airspace and are more often shot down).
   - Surviving strikes destroy the targeted city (with 50–90% population casualties) or silo.
4. **Mark fired sources** — silos, subs, bombers all flagged `launched: true`.
5. **DEFCON adjustment** — see §9.12.
6. **Clear queues**, increment round.
7. **End condition check** — see §9.13.

`wopr_resolveRound` also records each launch and its outcome (`hit`, `intercepted`, `shotdown`) in `state.strikes`. The UI resolves the round first, animates from that record, then commits the new state.

**Known rule quirks** (long-standing, behavior not yet changed):
- A targeted silo is always destroyed, even when the missile aimed at it is intercepted.
- A silo destroyed in step 1 still gets its own missiles away that round.
- CPU sides can waste interceptors on bombers.

### 9.12 DEFCON

Real-world semantics: 5 is peacetime, 1 is nuclear war.

- Games start at **DEFCON 3**.
- A round with any launch lowers it by 1 (floor 1).
- A round with no launches raises it by 1. Reaching **5** ends the game in peace.

The bar fills as tension rises: green at 3 and above, amber at 2, red at 1.

### 9.13 End conditions

In priority order. Each sets `state.outcome` (`title`, `quote`).

1. **Both sides annihilated** → mutual annihilation.
2. **One side annihilated** → the other side wins, for what that's worth.
3. **All launchers expended** on both sides → stalemate.
4. **DEFCON 5** → peace, the most common ending between CPUs.

### 9.14 Help modal

A "?" button at the top-right of every WOPR screen opens a Field Manual modal explaining UNITS, FLOW, INTERCEPTS, and END conditions in one phone-screen-tall card. Click outside or on the ✕ to dismiss.

### 9.15 Balance numbers (CPU vs CPU on Hard, 6,000 games)

| Ending | Share |
|---|---|
| Peace (DEFCON 5) | 48% |
| One side wins | 31% (USA 15%, USSR 15%) |
| Mutual annihilation | 7% |
| Stalemate | 15% |

Average game: 5.3 rounds, 22M casualties across both sides, 4.8 of 10 US cities surviving. Moving from the old flat map to real distances shifted every ending by less than 2 points.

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
- **Web Worker for DaB AI** — Hard/Impossible block the main thread during their thinking budget. Acceptable for now.
- **Go captures display** — shows the wrong side's prisoners; minor display polish needed.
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
