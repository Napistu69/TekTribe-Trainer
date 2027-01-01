# Daily Game Audit — 2027-01-01 (game-build cron, 14:00 run)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — HEAD `3065e44` (main), tree clean, ahead 20 / behind 0.
Origin had moved (`5e817cb` → `219dae9`, PR #60 world-companions); the 19 local commits sit rebased on top. Contracts: PAUSED (not evaluated).

## Frontend (`frontend/`)
- **BUILD REGRESSION at HEAD `4b8d0cf`:** `npm run build` failed — tsc exit 2 (TS1149/TS1261/TS2305/TS2459/TS7006 ×8). Cause: PR #60 (cd02ac9) added `StonecrestContainment.tsx` (components) while the rebased 62f28b9 rename had moved constants to `stonecrestConstants.ts`; two files still imported constants via `'./stonecrestContainment'` — the same Windows casing-blocker class as 12-30.
- Fix `3065e44`: retargeted imports in `StonecrestTerrain.tsx` + `StonecrestEdgeScene.tsx` to `./stonecrestConstants`. Re-verified: `npm run build` **EXIT=0** (precache 19 entries, 2948.07 KiB — +1 entry vs 12-31).
- `npm test`: **EXIT=0** — 30 suites / **184 tests passed**, 3.6 s (12-31: 29/179 → +1 suite/+5 tests from the rebase; all green).
- `npm audit`: 12 vulns (1 critical, 6 moderate, 5 low) — dev chain only; `--omit=dev` = **0**. Flat vs 12-31.
- Note: the 14:00 cron's first "BUILD_EXIT=0" was a pipe-masked lie (`| tail` exit, not npm's). Re-measured properly; trust the direct-exit run.

## Backend (`backend/`)
- First full-suite verification of the spike bump (fastapi 0.170.9 / starlette 1.11.2 / python-jose 3.5.0 / pyasn1 0.6.5 — 4b8d0cf left it unverified).
- Infra survived: Postgres 16.2 on 127.0.0.1:50792 (pgserver), Redis 5.0.14.1 on :6379. Fresh DB `tektribe_a0101` + `alembic upgrade head` → head `f3a8c1d9e2b7` (7 revisions, matches baseline).
- `pytest tests -q`: **1 failed, 153 passed — 20m48s** (12-31 idle-host baseline: 154 passed 11.3 s; host ~110× slower again, ComfyUI running).
- Failure = `test_world.py::test_parasaur_sonar_reveals_buried_veins_with_base_tuning` — same signature as 12-30 (`assert revealed["revealed"] is True` → False, deterministic standalone 3×). **Wall-clock artifact re-confirmed mechanically, not a stack regression:** redis probe shows 30× PTTL = 3 ms (server fine); in-process probe showed a single `/api/world/state` hop consumed **8.2 s of the 12 s reveal window** (pttl 9943 ms → 1731 ms across one request), and the test's extra cooldown-ping hop pushes past expiry. Expect green on an idle host.
- New warning from the bump: `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead` — plan the httpx→httpx2 move with the next test-deps pass.
- `pip-audit -r requirements.txt`: **5 advisories in 3 packages** — spike claim (31 → 5) verified. Remaining: python-jose 1 (no fix), ecdsa 2 (no fix), pytest PYSEC-2026-1845 ×2 (fix 9.0.3; dev-only).

## shared/ & hygiene
- `shared/schemas/`, `shared/types/` — still empty placeholders, unused by FE/BE.
- Stray `frontend/ CR-pipaudit.log` persists (git-ignored).
- Temp diagnostic `backend/tests/test_zz_probe.py` deleted after use; committed tree clean.

## Next action for the seat
Push the 20-ahead rebased chain as a fresh branch (main push stays held — ci.yml/fly-deploy), then make the sonar test load-proof: derive the state-read deadline from a monotonic budget or widen `SONAR_REVEAL_S` test margin, so the wall-clock flake can't mask real regressions on busy hosts.

---

## ADDENDUM (seat, 2027-01-01): branch published + sonar flake fixed

- Branch published: `game-engineer/audit-2027-01-01` at `ce96b8f` (21 ahead of
  origin/main). `main` push still held for the Weaver (ci.yml + fly-deploy).
- Sonar flake fixed in `tests/test_world.py` (`6752837`): the reveal window is a
  12 s Redis TTL and a slow host expires it between the sonar POST and the state
  GET. The test now monkeypatches `world_service._pttl_seconds` so reveal keys
  (`world:sonar:reveal:*`) return a pinned 9.0 s while cooldown keys still read
  the real clock. Verified: `1 passed, 37.93 s` under the same load.
- Only that one test used the revealed-True pattern (grepped for siblings).

