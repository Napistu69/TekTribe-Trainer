# Daily Game & Contract Audit — 2026-09-12 (TekTribe Game Architect cron)

Repo audited: `C:\TekTribe\Trainer\TekTribe-Trainer` (the job's `~/TekTribe/Trainer/{src,contracts,tests}` paths do not exist — actual layout is `backend/`, `frontend/`, no `contracts/`). HEAD `d2644ee` (2026-08-31).

## Measured results
- Frontend `tsc --noEmit`: PASS (exit 0)
- Frontend `npm run build`: PASS — 429.95 kB JS (127 kB gz), PWA sw.js generated, built in 2.17s
- Backend import check (`app.main`): PASS — all 15 routers register
- Backend `pytest tests`: **FAIL (collection error)** — `test_integration.py:17` imports `perform_care_action` from `app.services.care_service`; that symbol no longer exists. Uncommitted one-line fix in working tree (`BondEvent`→`ImprintEvent`) is incomplete — the stale import still blocks collection. Tests also require live Postgres (`postgresql+asyncpg://localhost/tektribe`).
- **Latent production bug:** `app/api/care.py:76` calls `care_service.perform_care_action(...)` and `:113` calls `care_service.get_cooldowns(...)` — neither is defined in `care_service.py` (only `get_care_state`, `apply_decay`, `apply_expedition_energy_drain`). Care router is registered at `/api`; any request → AttributeError → 500. Frontend currently routes care through `/api/inventory/*`, so the live path likely dodges it — but the mine is wired.
- Smart contracts: **none exist.** No `contracts/`, no hardhat/foundry config, no `@imtbl/wallet` transaction code anywhere in `src/`. Blockchain surface = Immutable Passport OAuth login only (`src/lib/passport.ts`, `loginWithRedirect` + env auto-init — matches known-good pattern).
- Deployment: napisnest.com → 200 (→ www); `/train` route → 200. Render backend `tektribe-trainer.onrender.com`: `/docs` 200, `/openapi.json` 200. Live deploy `dep-daar9vrn` status `live`, commit message = HEAD "Fix adult companion check for biome unlock" → prod matches git.
- Wallet/tx failures: N/A — no transaction surface shipped.
- Working tree: `M backend/tests/test_integration.py` + two Aug-27 "Delete conflict" files staged-for-deletion, uncommitted for 12 days.

## Doctrine / Oracle alignment
- "ARK" strings still in code that ships: `frontend/src/index.css` `--ark-red/blue/green/yellow` custom properties (present in the production CSS bundle) + comments in `companion_service.py:139`, `genetics_service.py:129`. Stated rule: never use "ARK" in code. Low severity, but CSS var names are inspectable in prod.
- Economy v3 (dust/shards/cuboids, egg shop, forge) and biome unlock are now wired to real endpoints — the Aug-24 "12 unreachable endpoints" finding has partially healed (`/api/economy/*`, `/api/forge/*`, `/api/inventory/*` all called by views).
- Overseer dialogue API (`/api/dialogue/*`) still has **zero frontend callers** — the Oracle-voice channel remains unwired server-side-only.
- No secrets committed (only `.env.example` files tracked).

## Recommended order
1. Defuse care router: either delete dead `POST /api/care/{uuid}/{action}` + `GET cooldowns` from `app/api/care.py` (frontend uses inventory routes) or implement the missing service functions. One-line decision, prevents a 500 landmine.
2. Finish the Bond→Imprint rename pass in `test_integration.py` (stale `perform_care_action` import) so the suite collects; run against local `infra/pg`.
3. Rename `--ark-*` CSS vars (e.g. `--region-red`) and scrub ARK references from comments — protects the "legally distinct" posture.
4. Commit or discard the 12-day-old working tree changes; clear the Aug-27 delete-conflict files.
5. Wire `/api/dialogue/daily` into OverseerView so Oracle teachings reach players live.
6. Either create `Trainer/contracts/` when on-chain work starts, or amend this cron job's directives — it currently audits a contracts tree that does not exist. (Alephium remains back-burnered by user decision.)

**Verdict: 🔵 ATTENTION NEEDED** — builds green, deployment live and matched to HEAD, but test suite is non-collecting and a dead care-route 500 path is registered in production code.
