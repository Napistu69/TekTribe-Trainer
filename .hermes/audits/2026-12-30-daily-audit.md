# Daily Game Audit — 2026-12-30 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — HEAD before work `069a4d9`, tree clean.
Contracts: PAUSED (not evaluated).

## 1. Frontend build FAIL — FIXED (casing collision)

Cron finding: `tsc` exit 2, `src/world/stonecrestContainment.ts` vs
`StonecrestContainment.tsx` basename case-collision (TS1149) so
`StonecrestEdgeScene.tsx:10` resolved to the constants file and lost 4 exports
(BasaltRidgeRing, StonecrestGroundSkirt, StonecrestSkyDome, TekContainmentDome).

Fix applied (`31eea8b`):
- `git mv frontend/src/world/stonecrestContainment.ts frontend/src/world/stonecrestConstants.ts`
- updated imports in `cameraMode.ts`, `StonecrestContainment.tsx`,
  `__tests__/stonecrestContainment.test.ts`, `__tests__/stonecrestHorizon.test.ts`
- updated the two `readSrc('world/stonecrestConstants.ts')` strings in the test
- verified no other case-collisions exist in `frontend/src`

Verified on Windows:
- `npx tsc --noEmit` exit 0
- `npm run build` exit 0 — 10.50s, precache 18 entries (2936.39 KiB)
- `npm test` — 28 suites / 150 tests passed (4.08s)

## 2. Backend "6 real failures" — NOT code defects

Cron: pytest 6 failed / 20 passed / 128 errors; called the 6 `test_passkey_auth.py`
failures "real and DB-independent" (401 "Authentication failed" + KeyError
'session_token').

Reproduced with **Postgres down** (pgserver had stopped, only Redis :6379 live):
`tests/test_passkey_auth.py -q` -> 6 failed, 10 passed.

With **Postgres up** (pgserver restarted -> 127.0.0.1:54935):
`tests/test_passkey_auth.py -q` -> **16 passed in 21.40s**.

The 6 "real" failures were the same infra gap: with no database the app returns
401, which surfaces as a `KeyError 'session_token'` in the test. Not passkey bugs.

## 3. Full suite not re-verified today

After the DB restart: DB recreated + 7 migrations applied (`f3a8c1d9e2b7` head),
then `pytest tests -q` **timed out at 500s** (hung ~21-46%). Standalone:
- `test_forge.py::test_missing_ledger_insufficient_refine_does_not_create_row` -> 1 passed, 4.84s
- `test_forge.py` -> 23 passed in **120.02s** (5.2s/test vs 0.075s/test on 12-28)

No stuck pytest processes; the 6.2 GB python is ComfyUI. Machine appears
resource-loaded; per-test time is ~70x the 12-28 baseline. Full-suite result
remains **unverified** for 12-30.

## 4. Environment notes

- Hermes scratch pruning removed the scratch dir contents (pgserver venv, the
  portable Redis zip, my scripts) — only `pgdata/` survived. The running
  Postgres and Redis processes stay alive from memory, but cannot be restarted
  from scratch without re-downloading.
- Branch `game-engineer/deps-audit-2026-12-27` now at `31eea8b`.
