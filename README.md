# Family Game Box

A collection of online multiplayer mini-games played only within the family. Everyone creates or enters a room from their own phone. The first game is Dog & Cat Shogi.

- Production: https://family-game-box.hiro2tdn.workers.dev/
- Specs: overall [docs/spec.md](docs/spec.md), per game [docs/games/](docs/games/) (list: [docs/games/README.md](docs/games/README.md))
- Development rules: [CLAUDE.md](CLAUDE.md); code map [docs/dev/code-map.md](docs/dev/code-map.md); checking tips [docs/dev/checking.md](docs/dev/checking.md)

## Usage

```bash
npm ci           # install packages exactly as in package-lock.json
npm run dev      # screen-only dev server (/api doesn't work; check online play on the PR preview)
npm test         # rule and sync tests (Vitest)
npm run lint     # code style check (ESLint)
npm run e2e      # screen tests (Playwright; also runs the room server locally)
npm run build    # type check (screens and Worker) + production build
```

## Architecture

- Screens: Vite + React + TypeScript (`src/`)
- Room management: Cloudflare Workers + Durable Objects (`src/worker/`)
- Game communication: over the room's WebSocket; the room server is the referee (checks every action, starts games). Browsers never connect directly
- Deploy: a push to main auto-deploys via Cloudflare Workers Builds. Each PR gets a preview URL
