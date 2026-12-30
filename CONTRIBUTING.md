# Contributing to WOPR

WOPR is a mobile-first React + Vite app with five turn-based strategy games on one menu: Tic-Tac-Toe,
Connect Four, Dots & Boxes, Go and Global Thermonuclear War. Fixes and improvements are welcome.

## Build and run

```bash
npm install
npm run dev        # Vite dev server
npm run build      # → dist/
npm run preview    # serve the build
```

## Architecture

React 18 (function components), Vite 6, ESM. The app shell is the game-selection menu; each game is a
self-contained component under `src/`, owning its own turn state and win detection. [REFERENCE.md](./REFERENCE.md)
has the full architecture and the rules of each game. Read the part about a game before changing it.

## Conventions

- **Self-contained games.** Use React function components and hooks, and put shared UI in the shell.
- **Every screen size and orientation.** Check a change on a small phone, a phone on its side, a tablet and a desktop.
  Boards scale to the space they get, so don't add fixed pixel sizes.
- **War game.** Rules live in `src/games.jsx` and drawing in `src/globe.jsx`. Anything you can do on the globe must
  also be a button in the panel.
- **Generated data.** `src/geo.js` is generated; don't edit it by hand.
- **Icons.** The animated SVGs in `src/icons.jsx` must look finished when still (reduced motion) and stop moving
  during play.
- **No tracking or analytics.**

## Pull requests

Branch from `main`. A push to `main` deploys to the live site, so it has to stay shippable.

In the pull request, say which screen sizes you checked. If you changed a game's rules, update
[REFERENCE.md](./REFERENCE.md) in the same change.
