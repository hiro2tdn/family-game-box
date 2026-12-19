# Checking tips

How to check a change locally, on previews and in multiplayer. The must-follow rules are in `CLAUDE.md`.

- `npm run dev` (Vite) doesn't serve `/api/*`, so check online play on the preview URL
- Before making a PR run `npm test`, `npm run lint`, `npm run typecheck`, `npm run e2e` (e2e too when looks or behavior change). Package versions are pinned by `package-lock.json` (install with `npm ci`; use `npm install` only when adding/upgrading a package, and commit `package-lock.json` with it). This environment has Playwright's browser installed (don't run `npx playwright install`; upgrading `@playwright/test` breaks the match with the installed browser)
- Screens can first be checked locally with `npm run e2e` (the room server runs too). Still check on the PR preview URL as before
- Multiplayer can be tried in several tabs of one browser. Tabs share localStorage, so in each joining tab first open `/api/rooms`, run `localStorage.removeItem('kazoku-game-box:play')`, then open the room's invite link (`/?room=<code>`) (every time, per joining tab). Otherwise it re-enters as another participant. On previews and production, make a test room of your own (never join the family's room; don't write its code anywhere)
- When a connection with the same role comes from another tab, the old one stops with "Opened on another screen" (as specified)
- Right after a deploy, cached old HTML can make JS 404. If the room screen file is missing the page reloads once automatically; if that still fails, reopen with `?v=<commit>` on the URL
- Workers Builds occasionally fails transiently (e.g. a package version just published to npm can't be downloaded yet). If it doesn't look like a code problem, retry with an empty commit. Don't retry repeatedly while the cause persists; retry after it's resolved (e.g. once npm serves it)
