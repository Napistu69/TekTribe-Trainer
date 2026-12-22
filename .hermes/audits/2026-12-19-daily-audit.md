# Daily Game Audit — 2026-12-19 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — HEAD `cde6c1b` (2026-12-18), tree clean (untracked: `.hermes/audits/`, `fly.toml`). Contracts: PAUSED (not evaluated).

## Frontend
- `npm run build` (tsc && vite build): exit 0 — 98 modules, 8.58s, 98 modules; `dist/assets/index-CiOhN80Q.js` 1,920.83 kB (gzip 471.06 kB); >500 kB chunk warning (non-blocking); PWA sw.js + manifest generated.
- Tests: jest configured (`"test": "jest"`), 0 test files match — absence, not breakage.
- `npm audit`: 44 vulns (6 low, 30 moderate, 6 high, 2 critical) — up from 17 (2026-09-16). Critical: `cross-spawn` (fixable), `vite` (fix = major bump to 8.4.4). High (transitive): brace-expansion, fast-uri, js-yaml, react-router, source-map-js, ws. Direct deps affected: @imtbl/wallet, jest, react-router-dom, vite, vite-plugin-node-polyfills, vite-plugin-pwa. axios/follow-redirects overrides in place (cde6c1b).
- `npm outdated`: @imtbl/{auth,config,wallet} 2.24.8 → 2.26.0 within declared range.

## Backend
- `from app.main import app`: exit 0 — 51 routes total / 45 API (unchanged since 09-16).
- `pytest -q`: 1 passed, 9 errors — all `ConnectionRefusedError`; PostgreSQL (:5432) and Redis (:6379) not listening. Same infra block as every prior audit.
- `requirements.txt`: fully pinned (==).

## Shared
- `shared/README.md` only; `shared/schemas/` and `shared/types/` still empty.

## Regression check vs 09-16 blockers — BOTH FIXED
- `MiniGameCanvas.tsx`: `companionUuid` prop → `companion_uuid` in POST body (line 61). ✅
- `BaseMiniGame.ts`: `.setName('timer')` (47), `.setName('score')` (53). ✅

## Next action
`npm audit fix` in frontend/ (non-breaking tier) to clear the fixable high/critical transitive advisories, then re-run build + audit to confirm counts.
