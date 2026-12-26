# Daily Game Audit — 2026-12-26 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — **HEAD pinned: `29322cc`**, tree clean.
Contracts: PAUSED (not evaluated).

## The audit's next action, executed: Postgres + Redis up -> 115 passed

The cron reported `pytest` 10 passed / 105 errors with no listeners on :5432/:6379.
Both services are now running locally and the suite is green.

### Services (both in scratch, no system install, no admin)

| Service | How | Address |
|---|---|---|
| PostgreSQL 16.2 | `pgserver==0.1.4` (cp311-win_amd64 wheel) in scratch venv | 127.0.0.1:50468 (random port per start) |
| Redis 5.0.14.1 | `tporadowski/redis` portable zip (Redis-x64-5.0.14.1.zip) extracted to scratch | 0.0.0.0:6379 (`redis-cli ping` -> PONG) |

### Backend suite

```
DATABASE_URL=postgresql+asyncpg://postgres:@127.0.0.1:50468/tektribe
LOCKDOWN_MIN_IMPRINT=100 LOCKDOWN_MIN_CARE_ACTIONS=50 LOCKDOWN_MIN_DAYS=7
pytest tests -q  ->  115 passed, 5 warnings in 8.56s   EXIT=0
```

Prior: 10 passed / 105 errors (no listeners). All 105 errors were environmental.

Note: the suite still defaults to `localhost:5432`; without `DATABASE_URL` set it
reports connection errors. The lockdown thresholds are needed for
`test_lockdown_enforcement` (config defaults are 0).

### Frontend (verified)

- `npm test`: 4 suites, 29 tests passed (1.5s) — the new test suites exist.
- `npm run build` exit 0 (10.95s per audit).
- `npm audit`: 12 total (5 low, 6 moderate, 1 critical — vite dev-server, dev chain);
  `--omit=dev` = 0.

### Backend dependency advisories (from the audit, not re-run)

pip-audit: 31 vulns in 5 packages. Fixable: pyasn1, starlette (needs FastAPI bump),
pytest, ecdsa; `python-jose 3.4.0 PYSEC-2026-4298` has no fix.

## Next action
1. Keep both services running for the next audit (they live in the scratch dir and
   do not survive a reboot).
2. Push decision — backend/** still triggers the Fly deploy.
