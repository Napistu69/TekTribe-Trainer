# Daily Game Audit — 2026-12-23 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — **HEAD pinned: `c3abaf7`** (2026-12-22, local, ahead 2 of origin/main `9ae14da`), tree clean at start.
Contracts: PAUSED (not evaluated).

## Frontend
- `npm run build` exit 0 (9.6s), main bundle 1,914.92 kB (gzip 468.71) — >500 kB warning.
- jest: 0 test files.
- `npm audit`: 14 vulns (5 low, 6 moderate, 2 high, 1 critical). Prod-only: 2
  (react-router high, react-router-dom moderate). Unchanged since 12-21.

## Backend — the integration suite ran for real (Postgres up)

Local PostgreSQL (pgserver 16.2 skin, `127.0.0.1:54888`) from the 12-22 run was still
listening. The cron's own `pytest` run reported 10 passed / 9 errors because it did not
set `DATABASE_URL` — the tests default to `localhost:5432`.

Corrected run against the same tip with `DATABASE_URL` + lockdown thresholds set:

**18 passed, 1 failed (6.08s)** — down from 10 passed / 9 errors.

### Real bug found: lockdown was disabled by a stale env name

`app/core/config.py` defaults all three lockdown thresholds to 0:

```
lockdown_min_imprint: int = 0
lockdown_min_care_actions: int = 0
lockdown_min_days: int = 0
```

`backend/.env.example` carried the pre-rename names — `LOCKDOWN_MIN_BOND=100` and
`BOND_MAX=1000` — which a `Settings(BaseSettings)` field lookup never binds to
`lockdown_min_imprint` / `imprint_max`. With no `.env`, values stay 0, so
`is_in_lockdown()` passes every graduation check vacuously, graduates the user, and
returns False. **Every new account graduates from lockdown on creation.**

Proved by running with the field names set:
`LOCKDOWN_MIN_IMPRINT=100 LOCKDOWN_MIN_CARE_ACTIONS=50 LOCKDOWN_MIN_DAYS=7`
-> `test_lockdown_enforcement` passed (1 passed, 0.22s).

Fixed in `.env.example` (`LOCKDOWN_MIN_IMPRINT=100`, `IMPRINT_MAX=100`).
**Production note: if the Fly deployment does not set LOCKDOWN_MIN_IMPRINT etc. as
secrets, lockdown is inert there too.**

### Stale assertions fixed in tests/test_integration.py

| Line | Was | Now |
|---|---|---|
| 99 | `life_stage == 'hatchling'` | `'baby'` (companion_service.py:50 sets `baby`) |
| 100 | `companion.bond_level` | `companion.imprint_level` (bond->imprint rename) |
| 169, 213 | `str(companion.uuid)` | `[str(companion.uuid)]` — `dispatch_expedition` takes `list[str]`; `len()` on a 36-char UUID raised "Maximum 3 companions per expedition" |
| 179-180 | `'success' in outcome`, `'dust_gained' in outcome` | `outcome['expedition_uuid']`, `'total_dust_gained' in outcome` (actual keys) |

### Remaining single failure

`test_dialogue_system` — `redis.exceptions.ConnectionError` on `localhost:6379`.
Redis is still not running (no native Windows Redis, no Docker). No `infra/` dir
exists in the repo.

## Shared
- `shared/schemas/`, `shared/types/` still empty.

## Next action
1. Bring up Redis (or `fakeredis`) to clear `test_dialogue_system`.
2. Decide whether the Fly deployment sets the lockdown thresholds as secrets.
3. Push `264b4c1` + `c3abaf7` + today's fixes — a `backend/**` push triggers the Fly
   deploy (`alembic upgrade head` on production).
