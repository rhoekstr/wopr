# CLAUDE.md

Canonical, version-controlled guide for working in this repo. Keep it in sync with the code and
[`REFERENCE.md`](./REFERENCE.md) (the full architecture + gameplay spec).

## What WOPR is
A mobile-first **React + Vite** app hosting five turn-based strategy games on one menu — Tic-Tac-Toe,
Connect Four, Dots & Boxes, Go, and a WarGames-styled Global Thermonuclear War. Live at
**wopr.awrylabs.com**. Awry Labs: privacy-first, no tracking.

## Build / run / deploy
```bash
npm install
npm run dev        # Vite dev server (HMR)
npm run build      # → dist/
npm run preview    # serve the build
```
**Deploy is automatic:** a push to `main` builds via GitHub Actions and publishes to GitHub Pages. The
custom domain is bound by `public/CNAME` (Vite copies it into `dist/`) plus a Cloudflare DNS
`CNAME wopr → rhoekstr.github.io`. **Don't delete `public/CNAME`** — losing it breaks the custom domain
on the next deploy. Because main auto-deploys, **main is always shippable**.

## Architecture
React 18 (function components), Vite 6, ESM. The app shell is the game-selection menu; each game is a
self-contained component under `src/`, owning its own turn state and win detection. The full
architecture and per-game gameplay spec is in `REFERENCE.md` — read it before changing a game, and
update it in the same change.

## Conventions
- React function components + hooks; keep each game self-contained; shared UI in the shell.
- **Mobile-first, every orientation** — check each change on a small phone, a phone on its side, a tablet and a
  desktop. Boards scale to the space they get; don't add fixed pixel sizes.
- **War game**: rules live in `src/games.jsx`, drawing in `src/globe.jsx`. Anything you can do on the globe must also be
  a button in the panel. `src/geo.js` is generated data; don't hand-edit it.
- **Icons**: animated SVGs live in `src/icons.jsx`. They must look finished when still (reduced motion) and stop moving during play.
- No tracking / analytics (Awry brand rule).
- Commits: branch from `main`.

## Docs
- **CLAUDE.md** (this) — orientation, build/deploy, conventions.
- **README.md** — short front door.
- **REFERENCE.md** — full architecture + gameplay spec (source of truth; keep current with game changes).

## After every push
Tell the "awrylabs" session, which keeps awrylabs.com (folder `awrylabs.github.io`), what changed: anything new
people can do or see, a changed look, a changed status, a change in what is saved or contacted, or a claim that is no
longer true. Don't edit that site yourself. If the push changes nothing for it, say so in one line.

That session is also the expert on how people and AI models find and use our public repositories: search, GitHub
descriptions and topics, and documentation that a model can follow. Its standard is `AGENT-DOCS.md` in the same
folder. Ask it before you restructure the README, and consider its advice.
