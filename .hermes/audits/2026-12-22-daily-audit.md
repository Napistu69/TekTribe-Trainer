# Daily Game Audit — 2026-12-22 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — **HEAD pinned: `264b4c1`** (2026-12-21, local, ahead 1 of origin/main `9ae14da`), tree clean.
Contracts: PAUSED (not evaluated).

## Baseline correction (vuln count)

The 12-21 trail recorded `npm audit` 14 vulns and cited "down from 44 (12-19)". That baseline is **wrong**.

Provenance from the audit trail + commit dates:

| Date | HEAD | `npm audit` full tree | Source |
|---|---|---|---|
| 12-18 | `cde6c1b` | **44** (6 low, 30 mod, 6 high, 2 crit) | `.hermes/audits/2026-12-19-daily-audit.md` |
| 12-19 | `c91fd32` (`npm audit fix`) | **35** (5 low, 26 mod, 3 high, 1 crit) | measured after commit |
| 12-20 | `20c69ea` (`ws` override) | **32** (5 low, 24 mod, 2 high, 1 crit) | measured after commit |
| 12-21 | `20c69ea` | **14** (5 low, 6 mod, 2 high, 1 crit) | re-measured, no code change |

The 44 belongs to `cde6c1b` (12-18). Two fix commits landed between it and the 14:
`c91fd32` (12-19) took the tree 44 -> 35, and `20c69ea` (12-20) took it 35 -> 32. The
remaining 32 -> 14 drop happened with **no code change** — advisory-database revision.

**Corrected baseline: 35** (the figure at the last fix commit `c91fd32`). The 12-21 report
was the wrong one; it compared against the 12-19 trail figure from a different commit.

## Frontend
- `npm audit`: 14 vulns today (5 low, 6 moderate, 2 high, 1 critical) — re-confirmed.
- `npm audit --omit=dev`: 2 (1 moderate, 1 high) — react-router / react-router-dom only.
- `npm run build` exit 0, `tsc --noEmit` exit 0 (verified 12-21; unchanged code).
- jest: 0 test files — absence, not breakage.

## Backend — PostgreSQL is now UP (first time)

Local Postgres was brought up with `pgserver==0.1.4` (bundled PostgreSQL 16.2, cp311-win_amd64
wheel) in a scratch venv — no system install, no Docker, no admin. Server on
`postgresql://postgres:@127.0.0.1:54888/tektribe`.

### Alembic chain applied to an empty database — all four revisions succeeded

```
Running upgrade  -> 02af346352f7, Initial schema
Running upgrade 02af346352f7 -> a1b2c3d4e5f6, Make companion_uuid and loadout nullable in expeditions
Running upgrade a1b2c3d4e5f6 -> b7c1d2e3f4a5, sync imprint schema: rename bond columns/tables, add care_states.imprint_quality and inventory_items
Running upgrade b7c1d2e3f4a5 -> c8e1f4a2b6d0, widen users.passport_id from VARCHAR(255) to TEXT
```

This is the first live verification of `b7c1d2e3f4a5` (the bond->imprint drift fix) and of
`c8e1f4a2b6d0` (passport_id widening). Both apply cleanly to a fresh database.

### pytest: 14 passed, 5 failed (was 10 passed / 9 ConnectionRefusedError)

The 9 connection errors are gone. What was behind the wall:

| Test | Failure |
|---|---|
| `test_hatch_egg` | `assert 'baby' == 'hatchling'` — test expects old life-stage name; model now uses `baby` |
| `test_lockdown_enforcement` | `assert False is True` |
| `test_dialogue_system` | `redis.exceptions.ConnectionError` — Redis :6379 not running |
| `test_expedition_system` | `ValueError: Maximum 3 companions per expedition` |
| `test_full_player_journey` | `ValueError: Maximum 3 companions per expedition` |

4 of the 5 are real defects/stale assertions exposed by a live database; 1 is the Redis gap.

### Redis — NOT up

Redis :6379 is still not running (no native Windows Redis, no Docker). Blocks
`test_dialogue_system` only. Not yet attempted.

## Shared
- `shared/schemas/`, `shared/types/` still empty (0 files).

## Housekeeping (Overseer wire-off)
- `.hermes/audits/` committed to git (durable trail).
- Root `fly.toml` removed: superseded by `backend/fly.toml` (the CI workflow runs
  `flyctl deploy` from `backend/`). The root copy pointed at `backend/Dockerfile` with a
  Render-era mount path and mixed legacy/modern blocks.

## Next action
1. Fix the 4 non-Redis test failures exposed above (start with `test_hatch_egg` stale
   expectation and the `Maximum 3 companions per expedition` ValueError).
2. Bring up Redis (fakeredis / memurai / Docker) to clear `test_dialogue_system`.
3. Decide whether to push `264b4c1` (backend dep bumps) — a `backend/**` push triggers the
   Fly deploy + `alembic upgrade head` against production.
