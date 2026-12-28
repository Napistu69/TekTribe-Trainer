# Daily Game Audit — 2026-12-28 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — HEAD `037703a` (main), tree clean.
Divergence vs origin: **ahead 9, behind 24** (origin moved to `88fd8a6`, PR #58 passkey auth).
Contracts: PAUSED (not evaluated).

## Frontend (`frontend/`)
- `npm run build` (tsc && vite build): **EXIT=0**, 11.07 s, PWA precache 17 entries (3085.06 KiB). 500 kB chunk warning persists (TrainingView 1,495 kB, useGLB 754 kB — no manualChunks).
- `npm test`: **EXIT=0** — 18 suites / 106 tests passed, 5.6 s. Matches 12-27 post-rebase baseline.
- `npm audit`: 12 vulns (5 low, 6 moderate, 1 critical) — dev chain only; `--omit=dev` = **0**.
- package.json: 11 prod deps (react-router-dom ^7.18.8, phaser ^3.90.0, @imtbl/* 2.24.8, three ^0.168.0), 13 dev deps. Healthy; no unpinned majors.

## Backend (`backend/`)
- Env: pgserver 0.1.4 reattached overseer scratch `pgvenv` + game-engineer `pgdata` cluster → Postgres 127.0.0.1:50468; Redis already listening 6379.
- Used a FRESH db `tektribe_a1228` (DROP blocked in cron mode; fresh create = same clean-slate) + `alembic upgrade head` → 7 revisions, head `e7f2a9c4d1b8`.
- `pytest tests -q`: **134 passed, 5 warnings, EXIT=0**, 10.76 s. Identical to 12-27 post-rebase baseline.
- `pip-audit -r requirements.txt`: 31 advisory hits across same 5 packages — starlette 14, pyasn1 12, pytest 2, ecdsa 2, python-jose 1 (PYSEC-2026-4298, no fix version). requirements.txt: 12 exact pins, unchanged.

## shared/ & hygiene
- `shared/schemas/` + `shared/types/` — still empty placeholders, unused by FE/BE.
- Stray `frontend/ CR-pipaudit.log` on disk (git-ignored, harmless).
- Note: cron-mode approvals block DROP/`node -e` one-liners; workarounds = fresh DB name + grep instead of node.

## Next action for the seat
Rebase the 9 local commits onto `origin/main` (24 new incl. passkey auth), re-run both suites, then resolve the held push decision — `git push` to main triggers ci.yml + fly-deploy.yml.

---

## ADDENDUM (later same day): rebased onto the 24 new commits; backend green at 154

`origin/main` included **PR #58 — Replace Immutable Passport with TekTribe Passkey
auth** (plus PRs #55-#57: Carnotaurus v03, camp dark Stonecrest, Stonecrest 6-face
cubemap skybox). The passkey PR **removed all three `@imtbl/*` packages** from
`frontend/package.json` and added `PyJWT[crypto]==2.10.1` +
`cryptography==44.0.0` to `backend/requirements.txt`.

Rebase conflicts resolved:
- `backend/requirements.txt` — kept `python-jose[cryptography]==3.4.0` and added
  remote's `PyJWT[crypto]==2.10.1` + `cryptography==44.0.0`.
- `frontend/package-lock.json` — took HEAD, then `npm install` + `npm audit fix`.

Post-rebase verification:
- Backend: venv synced (cryptography 44.0.0, pyjwt 2.10.1); fresh DB + **7
  migrations** (new head `f3a8c1d9e2b7`) -> `pytest tests -q`: **154 passed,
  EXIT=0, 11.64s**.
- Frontend tests: `npm test` **28 suites / 150 tests passed** (4.3s).
- npm audit: 12 (5 low, 6 moderate, 1 critical); `--omit=dev` = 0.
- `origin/main` still pins `react-router-dom ^6.26.0` — my 7.18.8 bump is still unique.

### Windows-only blocker: frontend `tsc`/build cannot run on this host

`tsc --noEmit` fails on Windows with TS1261/TS1149/TS2459:
`src/world/StonecrestContainment.tsx` and `src/world/stonecrestContainment.ts`
differ only in file-extension casing, and `StonecrestContainment.tsx` imports
`./stonecrestContainment` (lowercase) — on a case-insensitive filesystem that
resolves back to the `.tsx` itself. `StonecrestEdgeScene.tsx` then can't find
`TekContainmentDome`. This is in `origin/main`, not my commits, and **CI on main
is green** (PR #58 CI + Deploy success 18:51), so it is a Windows-local
limitation only. `npm test` (jest) still passes.

Branch `game-engineer/deps-audit-2026-12-27` force-updated to `7b67ce0`.

