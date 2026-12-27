# Daily Game Audit — 2026-12-27 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — HEAD `58ced28`, tree clean, **7 commits unpushed** vs origin/main.
Contracts: PAUSED (not evaluated).

## Frontend
- `npm test`: 4 suites / 29 tests passed, 3.3s, EXIT=0
- `npm run build` (tsc && vite build): EXIT=0, 10.67s, PWA precache 16 entries (3006.99 KiB)
- `npm audit`: 12 (5 low, 6 moderate, 1 critical) — dev chain only; `--omit=dev` = 0

## Backend
- Env note: game-engineer scratch venv was pruned overnight; rebuilt pgserver 0.1.4 in overseer scratch
  (`$SCR/pgvenv`), reattached existing cluster `game-engineer/.../scratch/pgdata` → Postgres up on
  127.0.0.1:50468. Redis still listening on 6379.
- `pytest tests -q` with `DATABASE_URL=postgresql+asyncpg://postgres:@127.0.0.1:50468/tektribe` +
  `LOCKDOWN_MIN_IMPRINT=100 LOCKDOWN_MIN_CARE_ACTIONS=50 LOCKDOWN_MIN_DAYS=7`:
  **115 passed, 5 warnings, 9.15s, EXIT=0** (identical to 12-26 baseline)
- pip-audit (requirements.txt, fully pinned): 18 unique advisories in 5 packages —
  pyasn1 (8), starlette (7), ecdsa (1), pytest (1), python-jose (1, PYSEC-2026-4298 no fix)

## shared/
`shared/schemas/` and `shared/types/` are both empty dirs — placeholders unused by FE or BE.

## Next action
Push decision: 8 unpushed commits incl. backend/** changes (`fix(backend)` ×2) — pushing triggers the Fly deploy per 12-26 note; confirm the Fly release is intended, then push. Also fill or delete the empty shared/ dirs.
