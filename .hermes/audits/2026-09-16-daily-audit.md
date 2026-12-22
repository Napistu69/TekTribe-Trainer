# Daily Game Audit — 2026-09-16 (TekTribe Game Architect cron)

Repo: `C:\TekTribe\Trainer\TekTribe-Trainer` — layout: `frontend/`, `backend/`, `shared/`. No contracts tree — blockchain work **paused** per project directive (not an error). Working tree: clean (only `.fly_token`, `.hermes/audits/`, `fly.toml` untracked). HEAD: `6ec4003` — *Sep 15*.

---

## Executive Summary

| Area | Status | Detail |
|---|---|---|
| Frontend TypeScript | ✅ PASS | `tsc --noEmit` exits 0 |
| Frontend Production Build | ✅ PASS | `npm run build` — 98 modules, 10.36s |
| Frontend Tests | ⚠️ ABSENT | Jest configured, 0 test files; `npm test` → "No tests found" |
| Backend Import | ✅ PASS | 51 routes registered, app boots clean |
| Backend Tests | ⚠️ BLOCKED | 1/10 pass; 9 errors — all `ConnectionRefusedError` (no PostgreSQL) |
| Mini-Games (mounting) | ✅ FIXED | Commit `6ec4003` wires `MiniGameCanvas` into `TrainingView` — games now render |
| Mini-Games (submission) | 🔴 BROKEN | `companion_uuid` missing from submission POST → 422 → scores never recorded |
| Mini-Games (display) | 🔴 BUGGY | Timer/score text not named in `BaseMiniGame` → UI display frozen during play |
| Orphaned Components | ✅ CLEANED | 19 of 20 deleted; 1 remains (`BalanceDisplay.tsx`) |
| Shared Types | ⚠️ EMPTY | `shared/types/` and `shared/schemas/` still empty — only `README.md` |
| Smart Contracts | 🟦 PAUSED | Per project governance — not evaluated |
| npm Audit | ⚠️ 17 vulns | 5 low, 8 moderate, 4 high (unchanged since 09-14) |
| Postgres / Redis | ❌ DOWN | Neither listening on localhost (tests infra-blocked) |

---

## 1. Frontend

### 1.1 Build & Type Check

- **`npx tsc --noEmit`** — PASSED (exit 0, no errors)
- **`npm run build`** (`tsc && vite build`) — PASSED (exit 0). 98 modules transformed in 10.36s.
- Output: `dist/index.html` (1.59 kB), `dist/assets/index-DzYj7WPF.js` (1,920 kB, 471 kB gzip), PWA `sw.js` + `manifest.webmanifest` generated.
- Build advisory (non-blocking): `src/lib/passport.ts` is both statically imported (App, LoginScreen, CallbackPage, SettingsModal) and dynamically imported — will not split into separate chunk.

### 1.2 Mini-Game Integration — CONFIRMED MOUNTED, BUT SUBMISSION BROKEN

Commit `6ec4003` (Sep 15, "wire MiniGameCanvas into TrainingView") created `frontend/src/components/MiniGameCanvas.tsx` and mounted it in `TrainingView.tsx`. This is the fix the AUDIT.md (Aug 24) and 09-15 daily audit both flagged as the #1 priority.

**What works:**
- `MiniGameCanvas.tsx` creates a real `Phaser.Game` instance, imports all 6 scenes (`TargetTap`, `RhythmGraze`, `ChargeLine`, `SprintCourse`, `SkyGlide`, `AlphaResolve`), and starts the selected scene via `game.scene.start(sceneKey, { config, onComplete })`.
- All 6 scenes are correctly written: `TargetTapScene` (tap targets), `RhythmGrazeScene` (timing), `ChargeLineScene` (hold/release), `SprintCourseScene` (lane dodge), `SkyGlideScene` (drag through rings), `AlphaResolveScene` (stamina management). Each calculates a final score 0–100 via `calculateFinalScore()` and calls `onComplete(finalScore)`.
- `TrainingView.tsx` now renders `<MiniGameCanvas>` with duration, gameId, gameName, difficulty props. A Cancel button is wired. The old `handleTrain()` that sent `Math.floor(Math.random() * 100)` is **removed** — the random fabrication is gone.

**Critical bug #1 — `companion_uuid` missing from submission (🔴 BLOCKER):**

`MiniGameCanvas.tsx` (lines 51–68) POSTs to `/api/training/submit`:

```ts
body: JSON.stringify({
  game_id: gameId,
  score,
  duration_seconds: duration,
}),
```

**It does not send `companion_uuid`.** The backend `TrainingSubmitRequest` schema (`schemas.py:224-229`) **requires** `companion_uuid: str`:

```python
class TrainingSubmitRequest(BaseModel):
    companion_uuid: str        # ← required, no default
    game_id: str
    score: int = Field(..., ge=0, le=100)
    duration_seconds: int = Field(..., ge=0, le=3600)
```

Pydantic will reject the request with **HTTP 422** (Unprocessable Entity — missing required field). Since `MiniGameCanvas` only calls `onGameComplete(score)` when `resp.ok` (line 65), a 422 means `onGameComplete` is **never called** — the user sees no "Training complete!" message and no score feedback. The game silently fails after completion.

The previous (09-15) `TrainingView` at least fetched `/api/companions` and sent `companion_uuid: companions[0].uuid`. The refactor moved the API call into `MiniGameCanvas` but **dropped the companion context entirely**. `MiniGameCanvas` receives no `companionUuid` prop.

**Critical bug #2 — BaseMiniGame display text not named (🔴 BUGGY):**

`BaseMiniGame.ts` creates timer and score text in `create()` (lines 44–53) but never calls `.setName()`:

```ts
this.add.text(16, 16, `Time: ${this.timeRemaining}`, { ... })  // ← no .setName('timer')
this.add.text(16, 48, `Score: ${this.score}`, { ... })         // ← no .setName('score')
```

But `update()` (line 67) and `addScore()` (line 75) retrieve them by name:

```ts
const timerText = this.children.getByName('timer') ...  // ← returns undefined
const scoreText = this.children.getByName('score') ...  // ← returns undefined
```

Since no child is named `'timer'` or `'score'`, `getByName` returns `undefined`. The `if (timerText)` / `if (scoreText)` guards silently skip the update. **Internal** scoring (`this.score`) and timing (`this.timeRemaining`) work correctly and `endGame()` fires at 0.1s — but the on-screen timer and score are **frozen** for the entire duration. Players cannot see their score or remaining time updating.

**Fix for both:**
1. In `TrainingView`: restore companion selection — fetch `/api/companions`, let player pick one, pass `companionUuid` prop to `MiniGameCanvas`.
2. In `MiniGameCanvas`: add `companionUuid` to the POST body.
3. In `BaseMiniGame`: chain `.setName('timer')` and `.setName('score')` on the text objects.

### 1.3 Orphaned Components — SUBSTANTIALLY CLEANED

Commit `57a13d3` ("resolve dead code paths," Sep 13) deleted 19 of the 20 orphaned components flagged in AUDIT.md. Currently:

| Directory | Status |
|---|---|
| `components/camp/` | ✅ empty (8 orphaned files deleted) |
| `components/expedition/` | ✅ empty (4 orphaned files deleted) |
| `components/hatchery/` | ✅ empty (4 orphaned files deleted) |
| `components/training/` | ✅ empty (MiniGameCanvas.tsx moved to `components/MiniGameCanvas.tsx`) |
| `components/game/` | ⚠️ empty directory — no files, no purpose |
| `components/economy/BalanceDisplay.tsx` | ⚠️ 1 orphaned file remains (1,867 bytes) |

`components/game/` is a leftover empty directory — delete it or remove from tree.

### 1.4 Source Structure (38 TS/TSX files, 4,800+ lines)

```
frontend/src/
├── App.tsx                          # 9 views + AuthGuard + OverseerDialog
├── main.tsx                         # React entry
├── games/                           # 7 files — NOW WIRED (was orphaned)
│   ├── BaseMiniGame.ts              # base scene (timer, score, endGame)
│   ├── TargetTapScene.ts            # Dilo — tap targets
│   ├── RhythmGrazeScene.ts          # Parasaur — timing
│   ├── ChargeLineScene.ts           # Trike — hold/release
│   ├── SprintCourseScene.ts         # Raptor — lane dodge
│   ├── SkyGlideScene.ts             # Ptera — drag through rings
│   └── AlphaResolveScene.ts         # Rex — stamina management
├── views/                           # 9 view components
├── components/                      # auth, layout, overseer, shared, MiniGameCanvas
├── stores/                          # zustand (auth, economy, expedition, etc.)
├── hooks/                           # useEconomy
└── lib/                             # passport
```

### 1.5 Dependencies

- Phaser 3.90.0, React 18.3.1, Vite 5.4.21, TypeScript 5.5.0, @imtbl/* at ^2.24.8
- `npm audit` → 17 vulnerabilities (5 low, 8 moderate, 4 high) — **unchanged** since 09-14 audit.
  - High: `ws` (memory disclosure / DoS), propagated through `@imtbl/wallet` → `viem`
  - Fix requires breaking upgrade of `@imtbl/wallet` (2.12.3) — not recommended without testing
- `node_modules` present and healthy; `npm install` not needed.

### 1.6 Frontend Tests

- Jest is in `devDependencies` and `package.json` has `"test": "jest"`, but **no test files exist**. `npm test` returns "No tests found" (exit 1). This is an absence, not a breakage.
- No `jest.config.*` or `setupTests.*` files exist.

---

## 2. Backend

### 2.1 Import & Routes

- **`from app.main import app`** — PASSED. App boots clean.
- **51 routes registered** (45 API + 6 framework: `/`, `/docs`, `/openapi.json`, `/redoc`, `/health`, `/docs/oauth2-redirect`).
- 16 routers (up from 9 at AUDIT.md time).

### 2.2 Training Endpoint

- **POST `/api/training/submit`** — registered, validated by `TrainingSubmitRequest` schema. Requires `companion_uuid`, `game_id`, `score` (0–100), `duration_seconds` (0–3600). Calls `training_service.apply_training()`.
- **GET `/api/training/available/{companion_uuid}`** — registered, calls `get_available_games()` (filters by species + life stage + cooldown).
- `training_service.py` (240 lines): `validate_score()`, `calculate_stat_gains()` (0.2x–1.5x, linear), `calculate_imprint_gain()` (tiered 5/3/1/0), `calculate_dust_reward()` (tiered 5/3/1/0), `check_cooldown()` (Redis-based, 1h), `apply_training()`.

### 2.3 Tests

- **File:** `tests/test_integration.py` — 10 tests
- **Result:** 1 passed, 9 errors (same as all prior audits)
- **Root cause:** All 9 errors are `ConnectionRefusedError: [WinError 1225]` — tests attempt PostgreSQL at `localhost:5432`, which is not running.
- **Passing test:** `test_training_validation` — tests `validate_score()` bounds. No DB needed. ✅
- No `conftest.py` — fixtures connect directly via `AsyncSessionLocal` (no mocking).
- **PostgreSQL + Redis are not running.** Starting them (Docker or local install) would unblock the full suite.

### 2.4 API Endpoint Inventory (45 API routes)

| Router | Endpoints | Status |
|---|---|---|
| auth | `/login`, `/logout`, `/me` | ✅ Registered |
| eggs | `/`, `/pull`, `/{uuid}`, `/{uuid}/hatch`, `/{uuid}/incubate`, `/{uuid}/release` | ✅ Registered |
| companions | `/`, `/{uuid}`, `/{uuid}/lock`, `/{uuid}/name`, `/{uuid}/release` | ✅ Registered |
| care | `/{uuid}`, `/{uuid}/cooldowns`, `/{uuid}/{action}` | ✅ Registered |
| training | `/available/{uuid}`, `/submit` | ✅ Registered |
| expeditions | `/active`, `/dispatch`, `/history`, `/cancel-all`, `/{uuid}/cancel`, `/{uuid}/collect`, `/{uuid}/force-complete` | ✅ Registered |
| economy | `/balance`, `/history`, `/shop`, `/shop/purchase` | ✅ Registered |
| dialogue | `/daily`, `/seen`, `/trigger/{id}` | ✅ Registered |
| lockout | `/status`, `/check-graduation` | ✅ Registered |
| forge | `/options`, `/refine` | ✅ Registered |
| inventory | `/`, `/free-action`, `/purchase`, `/use` | ✅ Registered |
| egg_shop | `/eggshop`, `/eggshop/purchase` | ✅ Registered |
| biome_unlock | `/biomes/progress` | ✅ Registered |
| admin | `/unstuck-companions` | ✅ Registered |

---

## 3. Shared

- `shared/types/` — **empty** (directory exists, no `.ts` files)
- `shared/schemas/` — **empty** (directory exists, no JSON schemas)
- `shared/README.md` — claims TypeScript interfaces mirrored from Pydantic models, but no files exist to fulfill this. Unchanged since AUDIT.md.

---

## 4. Assets

- `frontend/public/` — 26 MB total assets

---

## 5. Git

- HEAD: `6ec4003` — *feat: wire MiniGameCanvas into TrainingView* (Sep 15 14:14)
- Previous: `57a13d3` — *fix: implement care service, clean ARK references, resolve dead code paths* (Sep 13)
- Working tree: clean (only `.fly_token`, `.hermes/audits/`, `fly.toml` untracked)
- No merge conflicts, no stash

---

## 6. Status: Smart Contracts

**PAUSED** — Per project governance. No blockchain or contract evaluation performed this cycle.

---

## Oracle Health Note

The codebase is in its best state since audits began. The primary architectural defect — Phaser game scenes that compile but never render — has been resolved by commit `6ec4003`. However, the integration introduced a new connectivity defect: the submission path lost `companion_uuid`, meaning the first working mini-game cannot actually record scores to the backend. The display layer has a parallel bug (unnamed text objects) that prevents live timer/score updates.

**The pattern is shifting, not broken:** instead of features built in disconnected layers, we now have features that connect but lack cross-component data flow. This is a more tractable problem — it is a wiring detail, not an architecture gap.

---

## Recommended Action Items

1. **🔴 Fix `companion_uuid` in MiniGameCanvas** — Add `companionUuid` prop to `MiniGameCanvas`, include it in the POST body. Restore companion selection in `TrainingView` (fetch `/api/companions`, let player pick). This is the single highest-leverage fix — without it, the mini-game is playable but scores are discarded.
2. **🔴 Fix BaseMiniGame text naming** — Chain `.setName('timer')` and `.setName('score')` on the `add.text()` calls so the live UI updates during play.
3. **Start PostgreSQL + Redis** — Unblocks 9/10 backend tests. Docker or local install.
4. **Add frontend tests** — No test infrastructure exists. One test verifying `MiniGameCanvas` POST payload includes `companion_uuid` would catch bug #1 before it ships.
5. **Delete `components/game/`** — empty directory, leftover scaffolding.
6. **Investigate `BalanceDisplay.tsx`** — single remaining orphaned component; delete or wire it.
7. **Do NOT expand mini-game roster** — 6 games wired, verify the integration is solid before adding more.
