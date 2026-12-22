# Daily Game Audit — 2026-12-21 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — HEAD `20c69ea`, tree clean (untracked: `.hermes/audits/`, `fly.toml`). Contracts: PAUSED (not evaluated). 8 commits since 12-19 baseline (`cde6c1b`): auth 500 fix (`8ad1e30`), Fly deploy CI (`e1031d6`), backend hardening + guides (`67fccfe`), `npm audit fix` (`c91fd32`), ws override (`20c69ea`).

## Frontend
- `npm run build` (tsc && vite build): exit 0 — built 8.79s; `dist/assets/index-vL1_Ej_3.js` 1,914.92 kB (gzip 468.71 kB); >500 kB chunk warning (non-blocking); PWA sw.js + manifest generated (precache 9 entries, 1919.23 KiB).
- Tests: jest configured, 0 test files — absence, not breakage.
- `npm audit`: 14 vulns (5 low, 6 moderate, 2 high, 1 critical) — down from 44 (12-19). Critical: vite (via esbuild; fix = major bump to 8.x). High: react-router, serialize-javascript.
- `npm outdated`: @imtbl/config 2.24.8 → 2.26.0 within declared range; all other majors held.

## Backend
- Environment gap found: pytest/fastapi absent from every local interpreter (12-19's run env no longer exists; no project venv). Global Python 3.11 site has drifted off pins (fastapi 0.135.1 vs 0.115.0).
- Audit ran in throwaway venv (scratch) with pinned `requirements.txt` — installed clean, exit 0.
- `from app.main import app`: exit 0 — 51 routes total / 45 API (unchanged).
- `pytest -q`: 10 passed, 9 errors, exit 1 (42.13s) — up from 1 passed/9 errors (12-19); the new auth + health/CORS/guides suites all pass. All 9 errors = ConnectionRefusedError in test_integration.py (PostgreSQL :5432 / Redis :6379 not listening — same infra block as every prior audit).
- `pip-audit -r requirements.txt`: 6 vulnerable direct pins — starlette 0.38.6 (8 advisories, fixes ≤1.3.1), python-multipart 0.0.12 (7, fix 0.0.30+), python-jose 3.3.0 (4, fix 3.4.0), pytest 8.3.0 (fix 9.0.3), ecdsa 0.19.2 (no fix).

## Shared
- `shared/schemas/`, `shared/types/` still empty (0 files); README only.

## Next action
Bring PostgreSQL + Redis up (repo `infra/` has installer bundles) and re-run `pytest -q` to clear the last 9 errors; in parallel, bump `python-multipart` 0.0.12→0.0.31 and `starlette` floor via fastapi pin to retire the worst backend advisories.
