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
