# Daily Game Audit — 2026-12-25 (game-build cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — **HEAD pinned: `7269d37`** (2026-12-24, local, ahead 4 of origin/main `9ae14da`).
Contracts: PAUSED (not evaluated).

## Frontend — npm audit fix clears the high; critical is vite, not elliptic

Cron's recommendation: run `npm audit fix` to clear the high serialize-javascript
chain. Done. `npm audit fix` this time *upgraded* workbox 7.3.0 -> 7.4.1 (60
changes) rather than downgrading it.

- `npm audit` full tree: 12 -> 12, but composition changed:
  - before: 5 low, 5 moderate, **1 high**, 1 critical
  - after:  5 low, 6 moderate, **0 high**, 1 critical
- `npm audit --omit=dev` -> **0** (unchanged; still no production advisories).
- `npx tsc --noEmit` exit 0; `npm run build` exit 0 — 8.71s, precache 9 entries
  (1939.27 KiB). Service-worker precache URLs identical before/after (9/9).

### Audit claim corrected: the critical is vite, not elliptic

The cron reported "1 critical elliptic via vite-plugin-node-polyfills chain,
needs breaking 0.28.0". Actual tree:

| Severity | Package | Range |
|---|---|---|
| **critical** | **vite** | <=6.4.5 (fix = vite@8.4.6, major) |
| moderate | esbuild, glob, minimatch, vite-plugin-node-polyfills, vite-plugin-pwa, workbox-build | — |
| low | elliptic, browserify-sign, crypto-browserify, create-ecdh, node-stdlib-browser | — |

`elliptic` is **low**, not critical, and it is in the dev-only polyfill chain.
The critical is Vite itself (dev-server advisories). All 12 are dev/build
toolchain — `--omit=dev` is 0.

### Vite 5 -> 8 feasibility (not attempted)

- Node v26.12.1 / npm 11.20.0 — satisfies Vite 8's engine requirement.
- Latest `vite-plugin-pwa`, `vite-plugin-node-polyfills`, `@vitejs/plugin-react`
  all declare peer `vite ^8.0.0`.
- But installed versions are vite 5.4.21, vite-plugin-pwa 0.20.5,
  @vitejs/plugin-react 4.7.0 — so this is a coordinated major migration across
  four packages (vite + 3 plugins), not a one-line bump. Not attempted.

## Backend
- Cron: pytest 10 passed, 9 ConnectionRefusedError (ran without `DATABASE_URL`;
  default is localhost:5432). With pgserver on 127.0.0.1:54888 and lockdown
  thresholds set (12-23): **18 passed, 1 failed** (`test_dialogue_system`,
  Redis down).
- `uv pip list --outdated`: fastapi 0.115.0 -> 0.168.5, celery 5.4.0 -> 5.7.0,
  httpx 0.27.0 -> 0.29.0 (all pins stale). Not bumped — the starlette floor fix
  requires this and it is its own task (fastapi 0.115 pins starlette <0.39).

## Shared
- `shared/schemas/`, `shared/types/` still empty.

## Next action
1. Redis to clear `test_dialogue_system`.
2. Decide on the Vite 5 -> 8 coordinated migration (dev-toolchain only).
3. Push decision (backend/** triggers the Fly deploy).

---

## ADDENDUM (later same day): origin/main moved 69 commits ahead

`git status` showed `[ahead 5, behind 69]`. PRs #22-#34 landed on origin/main:
248 files, +23,140 lines — `/world` 3D viewport, Ankylosaurus field companion +
GLB, companion collectible cards (Rare blue, Epic magenta), Sanctuary Hub 5-pillar
nav, Ember-Hearth Clearing viewport, Hatchery Master Egg v02, pickaxe + node
drops, OG Relic (Æ) Overseer guide, world audio, hotkeys/hotbar, vercel.json.

All five of my local commits were rebased onto `9753817`. Conflicts resolved:
- `backend/requirements.txt` — kept `python-jose[cryptography]==3.4.0`; dropped
  `passlib[bcrypt]` + `python-multipart` (remote removed them; neither imported,
  only `jose` is, in app/core/security.py).
- `backend/tests/test_integration.py` — took remote's superset assertions
  (`companion_results`, `total_dust_gained`, `rewards`).
- `backend/.env.example` — took remote's 0/0/0 (remote documents these as
  matching config.py defaults; remote rewrote `test_lockdown_enforcement` with a
  monkeypatch and a docstring acknowledging the 0 defaults).
- `frontend/package-lock.json` — took HEAD, then re-ran `npm install` + `npm audit fix`.

### Verified after the rebase

- `npx tsc --noEmit` exit 0; `npm run build` exit 0 (10.02s; precache **16
  entries** / 3006.99 KiB — the new 3D assets). react-router-dom 7.18.8 compiles
  and builds against the new `/world` code.
- `npm audit` full 12 (5 low, 6 moderate, 1 critical); prod `--omit=dev` **0**.
- Migrations: 5 now (new `d4e8a1c7b3f2 add nullable users.equipped_tool_tier`),
  single head. All 5 applied to a fresh pgserver PostgreSQL 16.2 DB
  (127.0.0.1:50468): 02af346352f7 -> a1b2c3d4e5f6 -> b7c1d2e3f4a5 ->
  c8e1f4a2b6d0 -> d4e8a1c7b3f2.
- Test suite grew 19 -> **115 tests**. With DATABASE_URL + lockdown thresholds:
  **22 passed, 93 failed** (6m45s). Dominant cause confirmed by running one:
  `redis.exceptions.ConnectionError` on localhost:6379 — Redis is not running.

