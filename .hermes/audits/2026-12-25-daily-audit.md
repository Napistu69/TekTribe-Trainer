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
