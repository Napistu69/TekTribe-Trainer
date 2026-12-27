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

---

## ADDENDUM (later same day): origin/main moved 30 more; rebased and green at 134

`origin/main` advanced another 30 commits (PRs #35-#47: tiered per-egg incubators,
Camp Expeditions tab, Parasaur v08, mobile UX polish, remove Clean/Care Kit) —
local was `ahead 8, behind 30`.

- Rebased the 8 commits onto origin/main — **no conflicts** this time.
- Post-rebase verification:
  - `npx tsc --noEmit` exit 0; `npm run build` exit 0 (10.00s, precache 17 entries
    / 3085.06 KiB)
  - `npm test`: **18 suites / 106 tests passed** (up from 4 / 29)
  - `pytest tests -q`: **134 passed, EXIT=0** (10.24s) after recreating the test DB
    and applying 6 migrations. First run gave 13 failed / 121 passed because the
    test run had created tables outside Alembic (`relation "user_incubators"
    already exists` on upgrade); dropping + recreating `tektribe` and running
    `alembic upgrade head` (6 revisions, new head `e7f2a9c4d1b8`) fixed it.
- Push decision deferred: `git push` to main triggers `ci.yml` + `fly-deploy.yml`
  (`backend/**` incl. requirements.txt python-jose 3.4.0). Pushed instead to a
  feature branch (no deploy — both workflows trigger on main only).

