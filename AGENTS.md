# AGENTS.md

## Project state & stack
- Client-only React 19 SPA scaffold (Vite 8, TypeScript 6, npm with `package-lock.json`). `src/App.tsx` is currently an empty fragment; no router, state library, or API client is installed.
- UI/styling stack is MUI v9 (`@mui/material`, `@mui/icons-material`) + Emotion (`@emotion/react`, `@emotion/styled`). No Tailwind or CSS Modules.
- `README.md` is untouched Vite template boilerplate — ignore its config snippets (React Compiler is not enabled; ESLint is not type-aware).
- No CI workflows or Prettier config exist. PR checks run locally (see below). `eslint.config.js` intentionally ignores `.openchamber` because those workflow scripts use top-level `return`/`await` — do not remove that ignore.

## Commands
- Install: `npm ci`; dev server: `npm run dev`
- Build + typecheck: `npm run build` (`tsc -b && vite build`).
  - Gotcha: root `tsconfig.json` is solution-style (`"files": []` + references), so `npx tsc --noEmit` checks **zero files** and exits 0. Use `npm run build` or `npx tsc -b` to typecheck.
- Lint: `npm run lint` (flat ESLint on `**/*.{ts,tsx}` only, non-type-checked, `react-refresh` vite rules).
- Test (one-shot): `npm test -- --run` (or `CI=true npm test`). Bare `npm test` starts Vitest and stays in watch mode in interactive terminals.
- Single test: `npm test -- --run src/path/file.test.tsx` (add `-t "<name>"` to filter by test name).
- Pre-commit verification gate (required by `ship-pr`, run all three even if one fails): `npm run build` → `npm test -- --run` → `npm run lint`. Do not weaken, skip, or delete tests or lint rules to pass.

## TypeScript & import conventions
- `tsconfig.app.json` enforces `verbatimModuleSyntax` → use `import type` for type-only imports; `noUnusedLocals` / `noUnusedParameters` → unused variables fail `npm run build`.
- `erasableSyntaxOnly: true` → do not use `enum`, `namespace`, or constructor parameter properties; use union string types and explicit fields.
- `allowImportingTsExtensions: true` and existing code imports with extensions (`import App from './App.tsx'`). Keep `.ts`/`.tsx` extensions in relative imports.
- No `@/` path alias is configured (no tsconfig `paths` or Vite `resolve.alias`); use relative paths.

## Testing quirks
- Vitest config lives in `vite.config.ts` (not a separate `vitest.config.*`): `jsdom` environment, includes **only** `src/**/*.{test,spec}.{ts,tsx}` (tests outside `src/` are silently skipped).
- Vitest globals are disabled (`globals` not enabled, `tsconfig.app.json` `types` is only `["vite/client"]`): always import `{ describe, it, expect, vi, ... }` from `'vitest'`.
- `@testing-library/react`, `@testing-library/jest-dom`, and `user-event` are **not installed**. Existing tests (`src/App.test.tsx`) use `createRoot` + `act` from `'react'` and `renderToString` from `'react-dom/server'`, with standard Vitest matchers (no `toBeInTheDocument()`).
- React 19 DOM `act()` requires setting `globalThis.IS_REACT_ACT_ENVIRONMENT = true` for the test and restoring it in `finally` (copy `src/App.test.tsx`).

## Layout & Git/PR conventions (from `.openchamber/workflows/ship-pr.js`)
- Entrypoint: `src/main.tsx` → `src/App.tsx` (renders `<StrictMode>` with no providers mounted yet). Feature modules live under `src/features/` (see **Frontend architecture pattern** below). `src/features/meal-plan/` and `src/test/` exist locally as empty, untracked scaffold dirs; rename/reuse `meal-plan/` into canonical `week-plan/` when implementing — do not keep both feature folders.
- Do not commit directly to `main` for feature work: work on `feature/<short-name>` branches and open PRs against `main` on GitHub (`origin`: `kblueberry/ratatoui-clientapp`, `gh` CLI). Never auto-merge.
- Commit message format: `<type>/<subject>` where `<type>` is `feat`, `fix`, `refactor`, or `chore`; imperative `<subject>` ≤ 72 chars, no trailing period. Never use `--no-verify`.
- Stage explicit paths (`git add -- <paths>`); include feature docs under `specs/`, but exclude local/tooling noise and local env files from feature commits (`.env` and `.env.*` except `.env.example` are gitignored — never `git add -f` them; also exclude `.specify/` local state, `.opencode/`, `.idea/`, `dist/`, coverage, logs) and unrelated WIP.

## Spec Kit (spec-driven development)
- Initialized for OpenCode (Spec Kit 1.2.5, sequential numbering). Slash commands live in `.opencode/commands/`: `/speckit.specify` → `/speckit.plan` → `/speckit.tasks` → `/speckit.implement` (plus `.clarify`, `.checklist`, `.analyze`, `.converge`, `.constitution`).
- `/speckit.specify` only creates `specs/NNN-<short-name>/` and writes `.specify/feature.json` — it does **not** create or switch git branches (no extension hooks configured; branch creation is left to `ship-pr` or manual git).
- `ship-pr` derives branch `feature/<short-name>` from `specs/NNN-<short-name>/` (strips numeric prefix) and requires all tasks `[X]` in `tasks.md` plus passing build/test/lint before committing.
- Active spec pointer is `.specify/feature.json` (gitignored, machine-local); downstream commands resolve it via `.specify/scripts/bash/check-prerequisites.sh`.
- `.specify/memory/constitution.md` is still the unedited template (placeholder `[PRINCIPLE_*]` tokens, not real rules).

## Frontend architecture pattern

**Pattern:** feature-oriented modular architecture (pragmatic Feature-Sliced Design, not full FSD ceremony) with four explicit boundaries:
1. **Route pages** — thin screen compositions that own URL params/search params and navigation.
2. **Features** — cohesive domain UI modules (`week-plan`, `meal-catalog`) with their own components, React Query hooks, and pure feature model helpers.
3. **Domain** — pure TypeScript concepts, types, validation schemas, and date/slot rules shared across features; no React, MUI, HTTP, or browser storage.
4. **HTTP API layer (`src/api`)** — typed async functions calling the real backend through one `httpClient`, plus DTO types/mappers, runtime error parsing, and central React Query key factories.

**Target status:** this is the target structure to build incrementally — do not create empty folders or future-only modules (`plan-sharing`, `auth`) before their features are implemented. Planned dependencies not yet installed are `react-router`, `@tanstack/react-query`, `zod`, and `date-fns` (optional later: `react-hook-form` + `@hookform/resolvers` for complex forms, `openapi-typescript` dev-only for schema types, MSW for network-level tests). The app talks to the real backend API in `../Ratatoui-app`; **do not build simulated localStorage repositories, fake latency layers, or a repository interface pass-through chain** for CRUD. `shared/config/routes.ts` is not used for path builders; route builders live in `app/router/paths.ts` (see leaf-module rule below).

### Directory structure

```text
.env.example                              # Committed template: required variable names, empty values (VITE_API_BASE_URL=)
.env                                      # Real local values (e.g. VITE_API_BASE_URL=http://localhost:3000/api); gitignored
src/
  main.tsx                                 # Entrypoint (StrictMode)
  App.tsx                                  # Default export; wraps AppProviders + RouterProvider
  App.test.tsx
  app/                                     # Composition root: wires everything; features import only leaf app/router/paths.ts
    providers/
      AppProviders.tsx                     # MUI ThemeProvider, CssBaseline, QueryClientProvider (future auth provider)
      queryClient.ts                       # QueryClient defaults (retry/backoff, staleTime policy)
    router/
      router.tsx                           # createBrowserRouter route table (data router enables useBlocker for dirty forms)
      paths.ts                             # Pure route builders + route param parsers (no React/page imports)
    layouts/
      AppLayout.tsx                        # Responsive shell + <Outlet />
      MainNavigation.tsx                   # Desktop AppBar nav + mobile burger/Drawer from one nav config
      navigationItems.ts                   # Single shared nav item list (label, to, icon)
    theme/
      theme.ts                             # MUI theme tokens, palette, typography, breakpoints
  pages/                                   # Route-level screens; page folder name = page component name (PascalCase)
    WeekPlanPage/
      WeekPlanPage.tsx                     # Default export; reads :weekStart, composes week-plan feature
      WeekPlanPage.test.tsx
    MealCatalogPage/
      MealCatalogPage.tsx                  # Catalog list + URL-synced search
    MealCreatePage/
      MealCreatePage.tsx                   # Composes MealForm + create mutation; always includes date + mealType
    PlannedMealEditPage/
      PlannedMealEditPage.tsx              # Loads occurrence by week + plannedMealId; edits schedule vs shared content
    NotFoundPage/
      NotFoundPage.tsx
  features/
    week-plan/                             # 7x3 calendar, slots, overflow popover, assignment/removal hooks
      api/                                 # React Query hooks ONLY (call src/api transport functions)
        useWeekPlan.ts
        useAddMealToPlan.ts
        useUpdatePlannedMealSchedule.ts
        useRemoveMealFromPlan.ts
      components/
        WeekGrid.tsx
        WeekNavigation.tsx
        MealSlotCell.tsx
        PlannedMealCard.tsx
        MealSlotPicker.tsx
        SlotOverflowPopover.tsx            # Popover listing overflow meals when +N more is clicked
      model/                               # Pure feature-local presentation helpers (no React/fetch)
        layout.ts                          # SLOT_CELL_HEIGHT, MEAL_CARD_HEIGHT, gaps, footer reserve
        slotDisplay.ts                     # Pure visibleCount/hiddenCount/overflowItems calculation
        slotDisplay.test.ts
      index.ts                             # Explicit named public exports only
    meal-catalog/                          # Reusable catalog UI, form, picker, catalog queries
      api/
        useMealCatalog.ts
        useCreateCatalogMeal.ts            # Only add when backend exposes catalog-only creation; current create uses week_plan
      components/
        MealForm.tsx                       # Form UI + zod validation; calls onSubmit(values); never calls API itself
        CatalogMealCard.tsx
        MealPicker.tsx
      model/
        mealFormSchema.ts                  # zod form schema + MealFormValues type
        mealFormSchema.test.ts
      index.ts                             # Explicit named public exports only
  domain/                                  # Pure shared model; cross-feature concepts and business/calendar rules
    catalogMeal.ts                         # CatalogMeal type (no date/mealType)
    plannedMeal.ts                         # PlannedMeal type, PlannedMealCardData view type, input types
    week.ts                                # LocalDate, MEAL_TYPES/MealType (never enum), local YYYY-MM-DD helpers, Monday..Sunday math
    week.test.ts
  api/                                     # Transport-only HTTP layer; no React hooks or JSX
    generated/
      schema.d.ts                          # Generated by openapi-typescript; committed; NEVER hand-edit
    httpClient.ts                          # Single fetch wrapper: base URL, JSON, 204, AbortSignal, ApiError
    ApiError.ts                            # Error class with status, code, field details
    errorSchema.ts                         # Handwritten zod runtime parser for error envelopes
    queryKeys.ts                           # weekPlanKeys, mealCatalogKeys (central key factories)
    weekPlan.ts                            # getWeekPlan, addMealToPlan, updatePlannedMeal (partial PATCH), removeMealFromPlan
    mealCatalog.ts                         # listMealCatalog (+ updateCatalogMeal once backend adds it)
    mappers.ts                             # DTO -> domain normalization (e.g. description ?? null)
  shared/                                  # Domain-free reusable helpers and UI primitives only
    config/
      env.ts                               # Validates VITE_API_BASE_URL and exports API_BASE_URL (no trailing slash)
    lib/
      debounce.ts                          # Domain-free generic utilities (optional, add only when needed)
    ui/
      ConfirmDialog.tsx
      EmptyState.tsx
      PageHeader.tsx
  test/                                    # Test-only helpers (non-test filenames so Vitest does not run them as suites)
    renderWithProviders.tsx                # Fresh QueryClient (retry: false) + MemoryRouter + ThemeProvider wrapper
    fixtures.ts                            # Factory functions for test DTOs/domain objects (not shared prod seeds)
    setup.ts                               # Vitest test.setupFiles: stubs test VITE_API_BASE_URL via vi.stubEnv
```

### Layer and dependency rules

- **Allowed import direction:** `app` → `pages` / `features` (public `index.ts` only) / `app` internals / `api` / `domain` / `shared`; `pages` → `features/*/index.ts` / `domain` / `shared` / `app/router/paths.ts` (pure route builders only); `features` → own internals / other feature `index.ts` (allowed direction only) / `src/api` / `domain` / `shared` / `app/router/paths.ts`; `src/api` → `domain` types, `shared/config`, `generated` types, external libs; `domain` → pure external libs only (never `shared`, `api`, React, or MUI); `shared` → `shared` and external libs only.
- **`app/router/paths.ts` is a pure leaf module:** pages, layouts, and feature navigation code may import route builders/parsers from it, but `paths.ts` itself must not import pages, features, components, or `router.tsx`.
- **Cross-feature imports:** go through the target feature's public `index.ts`, never deep internal paths. Only one direction is allowed: `week-plan` may use catalog UI (such as `MealPicker`) from `meal-catalog`, and `meal-catalog` must never import `week-plan`. Multi-feature page flows (e.g. create-and-assign) are composed in `pages/` or a feature mutation hook — never by creating circular feature imports.
- **Barrels:** keep `index.ts` at feature roots only, with explicit named exports (`export { WeekGrid } ...`, `export type { ... } ...`). Do not use `export *` or default-export re-exports through barrels.
- **Where logic belongs:**
  - Pure calendar/business rules shared by features → `domain/` (`week.ts`, slot invariants).
  - Pure logic used by one feature (pixel capacity math, form schema) → that feature's `model/`.
  - HTTP URLs, headers, query strings, DTO mapping → `src/api/` only.
  - React Query `useQuery`/`useMutation`, cache invalidation, `signal` wiring → `features/<name>/api/` hooks only.
  - Components/pages do not call `fetch` or raw `src/api` mutation functions directly for cached reads/writes — call feature hooks.
- **State ownership:**
  - **URL state (source of truth):** current week (`:weekStart`), catalog search (`?search=` via `useSearchParams`), future `planId` when plans are routable. Never mirror URL params into `useState` with a sync `useEffect`.
  - **Server/persisted state:** TanStack Query cache only. Do not copy query results into global Context/Zustand/Redux or duplicate arrays in `useState`. Local `useState` is fine for editable form drafts and ephemeral UI state (`anchorEl`, dialog open).
  - **Client UI state:** local `useState`/`useReducer` at the lowest common owner; React Context only for cross-cutting app services/session config, not meal lists.
- **Styling and responsive shell:** MUI v9 + Emotion only (no Tailwind/CSS Modules). Put theme tokens in `app/theme/theme.ts`, one-off styles in `sx`, reusable styled elements outside component bodies. Desktop nav (`md` and up) and mobile burger/`Drawer` render from one `navigationItems` array inside `AppLayout` wrapping `<Outlet />`.

### Routes and calendar/domain invariants

- **Canonical routes:**
  - `/` and `/week` → redirect (replace) to `/week/<currentMonday>` computed at render time (not a module-load constant).
  - `/week/:weekStart` → week grid (`:weekStart` is a Monday `YYYY-MM-DD`; parse/validate and redirect non-canonical params).
  - `/meals` → reusable catalog page (search in `?search=`, debounced).
  - `/meals/new` and `/meals/new?date=YYYY-MM-DD&mealType=lunch` → create page. `date` and `mealType` are always visible form inputs because current backend creates catalog entries via adding to a plan slot.
  - `/week/:weekStart/planned-meals/:plannedMealId` → planned meal edit page. Week-scoped URL is intentional because current API has `GET /week_plan` by range, not `GET` by meal id: navigation from grid uses cached week data and hard reload fetches only that week, finding the item across its 7 days. Handle missing/moved items with a friendly not-found state. (If backend later adds `GET /week_plan/meals/{id}`, `/planned-meals/:plannedMealId` may be introduced.)
  - `*` → `NotFoundPage`. Build all links with `paths.ts` builders (`weekPath`, `plannedMealPath`, `newMealPath`) instead of string concatenation.
- **Dates and week boundaries:**
  - Week starts **Monday** (`from` = Monday `YYYY-MM-DD`, `to` = Sunday = `from + 6 days`, inclusive). Verified backend behavior rejects non-Sunday `to` with `400 INVALID_WEEK_END`.
  - Keep local calendar dates as `YYYY-MM-DD` strings (`LocalDate`); store `createdAt`/`updatedAt` as ISO timestamps. Never derive a local date with `date.toISOString().slice(0, 10)` or unguarded `new Date('YYYY-MM-DD')` (UTC parsing shifts local days).
  - Week API response is already grouped (`data[date].breakfast/lunch/dinner` arrays ordered by creation time). Render days from computed Monday–Sunday dates, not `Object.keys(data)`, and use safe lookup `week?.data[date]?.[mealType] ?? []`.
- **Two meal types and two IDs (never mix):**
  - `PlannedMeal` = one scheduled occurrence (`id` = `plannedMealId`, `date`, `mealType`, `title`, `description`). Target shared-reference contract also returns `catalogMealId`.
  - `CatalogMeal` = reusable catalog template (`id` = `catalogMealId`, `title`, `description`; no date or slot).
  - Calendar React `key`s, card links, and delete/schedule mutations always use `plannedMealId`, never `catalogMealId` or title.
- **Fixed-height slots and `+N more` overflow (confirmed product rules):**
  - A slot may hold multiple meals (backend allows multiple distinct titles per slot; same trimmed title in same slot returns `409 DUPLICATE_MEAL`).
  - All 21 outer slot cells have one fixed height (`SLOT_CELL_HEIGHT`), including empty cells — adding/removing cards never changes row heights. Every card has one fixed height (`MEAL_CARD_HEIGHT`) across the grid, with line-clamped text and no flex shrink.
  - Because heights are fixed, compute visible capacity with a **pure function** in `week-plan/model/slotDisplay.ts` from layout constants — no `ResizeObserver`. First compute capacity without footer; if all items fit, render all without a footer. Otherwise reserve `OVERFLOW_FOOTER_HEIGHT` and compute `visibleCount` in the remaining height so the footer cannot push a card out in an oscillating loop.
  - Render visible items (`items.slice(0, visibleCount)`) in an inner container with `overflow: hidden`; render the `+N more` button footer outside that clipped container so it is never cut off.
  - Clicking `+N more` opens a MUI `Popover` (`SlotOverflowPopover`) anchored to the button and listing the remaining overflow items (`items.slice(visibleCount)`), rendered with the same card component/height. Each item links to its edit page (closing popover on navigate) and has its own accessible remove control. Close the popover when `hiddenCount` reaches `0`.
- **Removing vs. deleting from catalog:** calendar removal calls `DELETE /api/week_plan/meals/{plannedMealId}` only and never removes a catalog item. Backend delete is a hard `204 No Content` delete (no server undo); disable buttons while pending and handle `404 MEAL_NOT_FOUND` as already-gone (invalidate week and close UI cleanly, no scary toast).
- **Confirmed rule 3 — shared content edits (target backend contract):**
  - Meal **content** (`title`, `description`) belongs to the shared catalog entry; editing content from a planned card updates the catalog template and every planned meal linked by `catalogMealId` across all weeks.
  - Meal **schedule** (`date`, `mealType`) belongs to the one planned occurrence; moving Monday's card never moves Thursday's card.
  - Once backend exposes `catalogMealId` and `PATCH /api/meal_catalog/{catalogMealId}`, `PlannedMealEditPage` renders **two independent sections with separate Save buttons** to avoid cross-resource partial writes:
    - Schedule section → `PATCH /api/week_plan/meals/{plannedMealId}` (`date`/`mealType` only) → invalidate week keys.
    - Meal details section → `PATCH /api/meal_catalog/{catalogMealId}` (`title`/`description` only; `description: null` clears) → invalidate catalog keys **and all** `weekPlanKeys.all`.
  - Never fake shared propagation in the browser by fan-out PATCHing many planned rows. Never label an action as updating everywhere unless the backend call actually does so transactionally.

### Current backend contract vs. target rule-3 contract (important)

- **API URLs:** Swagger UI `http://localhost:3000/api/docs`, OpenAPI JSON `http://localhost:3000/api/docs-json`, base `http://localhost:3000/api`. Correct `localhost:3000` syntax is `http://localhost:3000`, not `localhost:/3000`.
- **Verify before wiring:** always check live `http://localhost:3000/api/docs-json` (and `Ratatoui-app` `main`) before assuming an endpoint exists — the local running process may be older than GitHub `main`. Do not hardcode assumptions from stale docs: `WeekPlanResponse.weekEnd` schema example in older docs showed a Monday, but runtime requires Sunday.
- **Endpoints on API `main` (`4408db81`):**
  - `GET /api/week_plan?from=<Monday>&to=<Sunday>`
  - `POST /api/week_plan/meals` (`{ date, mealType, title, description? }` → `201`; trims title; `400 VALIDATION_ERROR` with `errors: [{ path, message }]`, `409 DUPLICATE_MEAL`). Runs transactionally with catalog `findOrCreate` (one global entry per trimmed title; first description wins via `ON CONFLICT DO NOTHING`).
  - `PATCH /api/week_plan/meals/{id}` (partial `date`, `mealType`, `title`, `description` on **that planned row only**; `description: null` clears; `{}` → `400 EMPTY_UPDATE`; malformed/unknown UUID → `404 MEAL_NOT_FOUND`; duplicate title in target slot → `409`). Current `PATCH` never writes to catalog and never creates a catalog template for a newly typed rename title.
  - `DELETE /api/week_plan/meals/{id}` (`204` empty body; `404 MEAL_NOT_FOUND` for malformed/unknown/already-deleted id, never `400`/`500`; body ignored; catalog untouched).
  - `GET /api/meal_catalog?limit=100&search=...` (global; `limit` default `20`, max `100`; `search` max `140` and matches `title` OR `description` case-insensitively via `ILIKE`; ordered `title ASC, createdAt ASC`; returns `{ data: [...] }` with no cursor/total). Pass `limit=100` explicitly, debounce `search`, use `placeholderData: keepPreviousData`, and when `data.length === 100` show a non-blocking "Showing the first 100 matches — refine your search" note.
- **Until rule-3 backend changes land:** current API has no `catalogMealId` on planned meals and no `PATCH /meal_catalog/{id}`. Do not send `catalogMealId` or call `PATCH /api/meal_catalog/...` until Swagger confirms them. If `PlannedMealEditPage` is implemented before then, wire it honestly to occurrence-only `PATCH /week_plan/meals/{id}` with explicit user copy that edits affect only this planned meal, then switch to the two-section contract once backend ships it.
- **Catalog pagination later:** backend cursor/offset pagination is intentionally deferred. Keep `listMealCatalog({ limit, search, signal })` and key params structured as objects so adding pagination later does not change card components.
- **Payload rules for current API:**
  - `title` trim + `1..140` chars (`z.string().trim().min(1).max(140)`); `description` max `500` or `null`.
  - Compute dirty-only PATCH bodies; omit unchanged keys; send `null` (not `undefined`) to clear `description`.
  - Treat `description` as `string | null` after mapping `dto.description ?? null` because OpenAPI marks it both optional and nullable.
  - Map `400 VALIDATION_ERROR` `errors[].path` onto form fields, `409 DUPLICATE_MEAL` to a friendly slot/title conflict message, `404` to not-found/already-deleted handling, and network errors to a retryable message.

### HTTP, CORS, query keys, and future sharing

- **Env file location and roles:** `.env*` files always live at the **repo root** (Vite's default `envDir`), never inside `src/`. Two roles, strictly separated:
  - `.env.example` (**committed**): lists required variable names **without values** (e.g. `VITE_API_BASE_URL=`). Vite **never loads `.env.example`** — it is only a template/documentation for developers. When adding a new `VITE_*` variable, add its key (empty value) to `.env.example` and set a real value in your own local `.env`. Never put real values or secrets in `.env.example`.
  - `.env` (**gitignored, never committed**): holds the real local values, e.g. `VITE_API_BASE_URL=http://localhost:3000/api` (`http://{domain}/api` per environment). Setup step on a fresh clone: `cp .env.example .env` and fill in values. `.gitignore` contains `.env`, `.env.*`, and `!.env.example` — never force-add `.env` (`git add -f`). `VITE_*` values are inlined into the browser bundle even from a gitignored `.env`, so never put secrets/credentials in `VITE_*` variables (secrets belong on the backend only).
- **`src/shared/config/env.ts` contract:** single place reading `import.meta.env` (components, hooks, and `httpClient` never read `import.meta.env` directly). It reads `VITE_API_BASE_URL`, validates it at startup (non-empty, valid absolute `http(s)` URL via zod `.url()` or `new URL(...)`), and exports `API_BASE_URL` with trailing slashes stripped (`url.replace(/\/+$/, '')`). On missing/empty/invalid value, throw a clear startup error telling the developer to run `cp .env.example .env` and set `VITE_API_BASE_URL=http://localhost:3000/api` (and `npm run build` itself still succeeds without `.env` because build does not execute browser code). Export future `VITE_*` variables from this same module.
- **Base URL and path joining:** endpoint functions in `src/api` use relative endpoint paths **without** the `/api` prefix (`/week_plan`, `/meal_catalog`) and join with `API_BASE_URL` from `shared/config/env.ts` (`API_BASE_URL + path`), producing e.g. `http://localhost:3000/api/week_plan`. Never produce `/api/api/...`. (If `openapi-fetch` is ever used instead, generated OpenAPI `paths` keys already start with `/api`, so its `baseUrl` must be the origin without `/api` — do not mix the two conventions.)
- **CORS with full absolute URL (required backend change for local dev):** with `VITE_API_BASE_URL=http://localhost:3000/api`, browser requests go **directly** to port `3000` (cross-origin from Vite's `http://localhost:5173`) and do **not** pass through a Vite dev proxy. Backend `main.ts` in `Ratatoui-app` currently has no `app.enableCors`, so cross-origin browser calls (and `OPTIONS` preflight on POST/PATCH/DELETE with JSON) will fail until backend enables CORS for the SPA origin (e.g. `app.enableCors({ origin: ['http://localhost:5173'] })` in `src/main.ts`, plus restart, and configure for deployed origins later). Alternatively, a Vite proxy (`server.proxy['/api'] = { target: 'http://localhost:3000', changeOrigin: true }`) avoids CORS only when `VITE_API_BASE_URL` is the relative path `/api`; the project default is the full URL with backend CORS enabled.
- **`httpClient` rules:**
  - Accept `signal?: AbortSignal` and pass it to `fetch` so React Query can cancel stale requests.
  - Return `undefined` without reading `.json()` for `204` or empty bodies.
  - On non-2xx, parse body text/JSON defensively and throw `ApiError(status, message, code, fieldErrors)` validated via `errorSchema.ts` (zod). Current OpenAPI `4xx` definitions use `schema.example` without real object properties (and `PATCH 400` lacks `schema`), so do not rely on generated TypeScript error-body types.
  - Reserve status handling for later auth (`401` session/login, `403` permission denied, `409` conflict) so callers can distinguish them.
- **OpenAPI type generation:** use `openapi-typescript` on demand against `http://localhost:3000/api/docs-json` into `src/api/generated/schema.d.ts`, commit the output, and use `components['schemas'][...]` types in `src/api` (adapted by mappers). Never run type generation inside `npm run build` (builds must work when the local API is offline). Do not hand-edit generated files.
- **Query key factories (`src/api/queryKeys.ts`):** export `weekPlanKeys` and `mealCatalogKeys` objects with `all` prefix keys and input-object subkeys (`weekPlanKeys.range({ from, to })`, `mealCatalogKeys.list({ limit, search })`). Include every input affecting the request in keys. Centralizing keys lets catalog mutations invalidate week queries without importing `week-plan` internals.
- **Mutation invalidation defaults:**
  - Add/create planned meal (including catalog auto-create): invalidate `weekPlanKeys.all` and `mealCatalogKeys.all`.
  - Remove from calendar: invalidate `weekPlanKeys.all` only; never evict catalog entries.
  - Schedule-only update (`date`/`mealType`): invalidate `weekPlanKeys.all` (or both old and new week ranges if a move crosses week boundaries); catalog content cache stays valid.
  - Shared content update via future `PATCH /meal_catalog/{id}`: invalidate `mealCatalogKeys.all` and `weekPlanKeys.all` (all weeks, not just visible week).
  - Pass React Query `queryFn` `signal` into transport functions; disable submit/remove controls during `mutation.isPending`.
- **Future plan sharing, auth, and permissions:**
  - Today both `/week_plan` and `/meal_catalog` are global — do **not** send `planId` query/body params that backend does not declare (strict validation may return `400`).
  - When backend adds plan scoping, add real backend-issued `planId` to **both** week-plan and catalog request inputs and query keys together (obtained from backend, never invented UUIDs). Scope keys prevent one family's cached data appearing in another plan.
  - Client permission checks (string-union actions, pure `can(...)` policy helper, optional route guards) are UX only; backend must enforce membership and permissions on every endpoint. Clear query cache (`queryClient.clear()`) on logout/account switch.

## Development rules and naming conventions

### File and directory naming

| Item | Convention | Examples / notes |
|---|---|---|
| React component files (components, pages, layouts, providers) | `PascalCase.tsx` matching primary component | `WeekGrid.tsx`, `MealSlotCell.tsx`, `AppProviders.tsx` |
| Route page directory | `PascalCase` matching default-exported page component | `pages/WeekPlanPage/WeekPlanPage.tsx` |
| Feature directory | `kebab-case` domain noun/phrase | `features/week-plan/`, `features/meal-catalog/` (future `plan-sharing/`); never abbreviate (`lun` → always `lunch`) |
| Feature subdirectories | Fixed lowercase single words | `api/`, `components/`, `hooks/`, `model/` |
| Non-component `.ts` modules (hooks, helpers, API calls, schemas, constants) | `camelCase.ts` | `httpClient.ts`, `weekPlan.ts`, `useWeekPlan.ts`, `queryKeys.ts`, `week.ts`, `slotDisplay.ts` |
| Module `.tsx` files that export non-component objects containing JSX (route table config) | `camelCase.tsx` | `router.tsx` (exports `router`, not a component) |
| Files primarily exporting a class | `PascalCase.ts` matching class name | `ApiError.ts` exports `ApiError` |
| Tests | Colocated `<sourceFileName>.test.ts` or `.test.tsx` (match source base casing) | `slotDisplay.test.ts` next to `slotDisplay.ts`; `WeekGrid.test.tsx` next to `WeekGrid.tsx`; standardize on `.test.*` |
| Public barrel | `index.ts` at feature root only | Explicit named exports and `export type` |
| Generated files | Keep generator filename and header | `src/api/generated/schema.d.ts` — never rename or hand-edit |
| Env files | `.env.example` committed with keys only (`VITE_API_BASE_URL=`); `.env` gitignored with real local values | Vite loads `.env` (never `.env.example`) from repo root; keep `.gitignore` rules `.env`, `.env.*`, `!.env.example`; `VITE_*` is public in the client bundle — never secrets |

### Code naming conventions

| Construct | Convention | Good examples | Avoid |
|---|---|---|---|
| Components | `PascalCase` function components; feature/shared named exports; route pages and `App` default exports | `export function WeekGrid(...)`; `export default function WeekPlanPage()` | `export const weekGrid = ...`, class components |
| Component props type | `<ComponentName>Props` interface | `interface WeekGridProps`, `interface MealSlotCellProps` | `Props`, `IWeekGridProps`, `weekGridProps` |
| Hooks | `camelCase` starting with `use` in `camelCase.ts` files | `useWeekPlan.ts` → `useWeekPlan`, `useMealCatalog` | `fetchWeek`, `weekPlanHook` |
| React Query query hooks | `use<Resource>` | `useWeekPlan`, `useMealCatalog` (future `useCatalogMeal`) | `useGetWeekPlanDataQuery` (redundant `Data`/`Get` noise) |
| React Query mutation hooks | `use<Verb><Resource>` | `useAddMealToPlan`, `useRemoveMealFromPlan`, `useUpdatePlannedMealSchedule`, future `useUpdateCatalogMeal` | `useMutationWrapper`, generic `useSave` |
| API transport functions (`src/api`) | `camelCase` verb + resource noun | `getWeekPlan`, `addMealToPlan`, `updatePlannedMeal`, `removeMealFromPlan`, `listMealCatalog`, future `updateCatalogMeal` | `fetchData`, `apiCall1`, naming schedule update `updateMeal` ambiguously with catalog update |
| Calendar remove naming | Use `remove...` for removing an occurrence from the calendar; reserve `delete...` for permanent resource deletion if ever added | `removeMealFromPlan` calling HTTP `DELETE /week_plan/meals/:id` | Implying calendar removal deletes catalog template |
| Pure helper functions | `camelCase` verb-first | `getWeekDates`, `getWeekStart`, `formatLocalDate`, `parseLocalDate`, `toPlannedMeal`, `getSlotDisplay` | `weekStuff()`, `data1()` |
| Predicates / type guards | `is...`, `has...`, `can...` | `isMealType`, `isMondayLocalDate`, `canEditPlan` | `checkMealType` (unclear return meaning) |
| Variables and parameters | `camelCase`, specific domain nouns | `plannedMeals`, `weekStart`, `visibleCount`, `hiddenCount`, `overflowItems` | `data`, `arr`, `tmp`, `d` (except tiny local callback scopes) |
| Resource IDs | `camelCase` with explicit resource prefix | `plannedMealId`, `catalogMealId`, future `planId` | Bare `mealId` (ambiguous between two resources) |
| Booleans | Prefix `is`, `has`, `can`, `should`, or `open` UI state paired with anchor | `isPending`, `hasOverflow`, `isFormDirty`, `anchorEl` / `isOverflowPopoverOpen = anchorEl !== null` | `notLoaded`, `flag`, `statusBool` |
| Fixed constants | `UPPER_SNAKE_CASE` for module-level magic values/tokens; camelCase for key factory objects | `MEAL_CARD_HEIGHT`, `SLOT_CELL_HEIGHT`, `CATALOG_MAX_LIMIT`, `SEARCH_DEBOUNCE_MS`; `weekPlanKeys` | Repeating magic numbers (`140`, `500`, `100`, heights) in JSX |
| Union / enum-like values | `as const` tuple in `UPPER_SNAKE_CASE` + derived `type` (`PascalCase`); never `enum` | `export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner'] as const` + `export type MealType = (typeof MEAL_TYPES)[number]` | `enum MealType`, raw string literals duplicated in components |
| Object shapes and contracts | `interface` in `PascalCase` | `CatalogMeal`, `PlannedMeal`, `ApiErrorShape` | `IMeal` prefix |
| Unions, intersections, mapped types, function types | `type` in `PascalCase` | `MealType`, `UpdatePlannedMealPatch`, `SlotKey` | `type` alias duplicating an existing `interface` |
| Request / response types | Domain models without suffix; command bodies `<Verb><Resource>Input`; query params `<Verb><Resource>Params`; wire DTOs `<Name>Dto` when handwritten (or generated `components['schemas']` aliases) | `CreatePlannedMealInput`, `UpdateCatalogMealInput`, `ListMealCatalogParams`, `WeekPlanResponseDto` | Naming every domain type `...Interface` or mixing `Input`/`Payload`/`Body` randomly |
| Zod schemas and inferred types | `<name>Schema` (`camelCase`) + `z.infer` type (`PascalCase`) | `mealFormSchema` → `export type MealFormValues = z.infer<typeof mealFormSchema>` | Writing TS interface and zod schema separately with diverging fields when schema can be single source |
| Classes (rare; prefer functions) | `PascalCase`; explicit fields assigned in constructor | `ApiError` | TS constructor parameter properties (`constructor(private x: ...)`) — forbidden by `erasableSyntaxOnly` |
| Exception classes | `<Name>Error` extending `Error` | `ApiError` (sets `this.name = 'ApiError'`) | Throwing plain strings or untyped `{}` |
| Event handler props vs implementations | Props `on<Event>`; local handlers `handle<Event>` | `onSelectMeal`, `onRemoveMeal`, `onClosePopover` props; `handleRemoveClick`, `handleFormSubmit` locals | Naming prop callbacks `handleClick` and locals `onClick` |
| Styled components (Emotion/MUI `styled`) | `PascalCase` descriptive element role, declared outside component body | `SlotGridRoot`, `CardTitle`, `SlotList` | Defining `const Wrapper = styled(...)` inside render (remounts DOM each render); generic `Box1`, `Div2` |
| Query key factories | `camelCase` ending in `Keys` with `all` + specific scope methods | `weekPlanKeys.range({ from, to })`, `mealCatalogKeys.list({ limit, search })` | Inline arrays like `['meals', 1]` invented in components |
| Test names | `it('...')` / `test('...')` behavior sentence describing expected result | `it('shows +2 more and opens overflow popover with remaining meals')` | `it('works')`, testing internal state variable names |

### TypeScript, exports, and lint rules

- Follow existing TypeScript/import rules above (`import type`, `.ts`/`.tsx` extensions in relative imports, no `enum`/`namespace`/parameter properties). Do not use `enum` even for HTTP error codes — use string unions and `as const` objects.
- Keep relative imports unless an `@/` alias is explicitly configured in **both** `tsconfig.app.json` (`paths`) and `vite.config.ts` (`resolve.alias`); never add an alias in only one tool config.
- Use `unknown` for caught errors and external/parsed JSON, then narrow with `instanceof Error`, `instanceof ApiError`, or zod schemas. Do not use `any`, `@ts-ignore`, or non-null assertions (`value!`) without an explicit invariant comment — prefer guards that return/throw early.
- Give exported non-component functions, API functions, pure selectors, and hooks explicit return types. Component props must be explicitly typed with `<ComponentName>Props`.
- Respect `react-refresh/only-export-components` (enabled via `reactRefresh.configs.vite`): keep runtime non-component exports (constants that are objects/functions, helpers, hooks, schemas) out of component `.tsx` files and colocate them in adjacent `.ts` modules. `export type { ... }` in `.tsx` files is fine.
- Prefer named exports for feature/shared/domain/api modules; default export only for route pages and `App.tsx` (consistent for lazy routes and existing entrypoint). Never re-export the same component both ways from different paths.
- No commented-out code blocks. Comments should explain *why* (timezone rules, backend `409` quirks, capacity math), not restate obvious code. Match surrounding file formatting (no Prettier config — do not reformat unrelated files).

### React, forms, and UI development rules

- Function components only. Render pure UI from props/query data; do not fetch, write storage, or mutate external objects during render. Use `useEffect` for external subscriptions/synchronization with non-React systems, not for deriving values that can be computed during render or via `useMemo` (pure deterministic helpers need no `useMemo` unless profiling shows a need).
- Extract custom hooks when stateful logic is shared or complex (`src/features/<feature>/api/` for query/mutation hooks; `src/features/<feature>/hooks/` for UI stateful hooks). Pure calculations belong in plain `.ts` files, not hooks.
- Reusable form components (`MealForm`) own form field state + schema validation and call `onSubmit(values)` — they never call mutations or `navigate()` directly. Route pages/feature wrappers decide create vs update vs create-and-assign and navigation on success. Warn before discarding dirty forms (`useBlocker` from data router).
- On form reset after successful save or entity change, reset intentionally (e.g. form `key={entity.id}` or explicit reset on submit), never in an effect that overwrites user typing on every query refetch (`isFetching`).
- Accessibility and MUI semantics:
  - Use router-aware links (`component={RouterLink}` or `NavLink`) for navigation and real buttons for actions — never clickable `div`s without semantics.
  - Icon-only buttons (remove, burger, close) require an `aria-label` with context (e.g. `Remove Pancakes from Monday dinner`).
  - Never nest a `<button>` or remove `IconButton` inside a link/button card: render card title link and remove button as siblings.
  - Every input has a MUI `TextField` `label` (or explicit `<label htmlFor>`). Show server field errors via `error` + `helperText`.
  - Use MUI `Popover`/`Dialog` for overflow/confirm UI so focus and Escape/outside-click behavior are handled; do not set `role="grid"` unless implementing full grid keyboard navigation.
  - Keep `+N more` button outside the `overflow: hidden` card list container. Close overflow popover on item navigation and when hidden item count drops to `0`.
  - Confirm destructive removal or make pending state clear; never present client re-creation as true server undo.

### API, error, and test safety rules

- Parse and validate untrusted data at boundaries (form input with form zod schema; API error payloads with `errorSchema.ts`; stored query params with param parsers). TypeScript `as SomeType` casts do not validate runtime data — do not cast `await response.json()` to domain types without typing/parsing through transport contract.
- Handle `httpClient` errors centrally as `ApiError` and handle domain-specific codes (`DUPLICATE_MEAL`, `MEAL_NOT_FOUND`, `VALIDATION_ERROR`, `EMPTY_UPDATE`) explicitly in mutation/page hooks. Never swallow errors with empty `catch {}` — show a user-understandable error state or rethrow to an error boundary.
- **Never mutate the developer's live local database from automated tests:** unit/component/integration tests run in Vitest and must stub `globalThis.fetch` (or MSW handlers if added). Never run test suites against `http://localhost:3000` for POST/PATCH/DELETE calls. Test error shapes with the real documented envelopes (`{ statusCode, code, message, errors? }`).
- **Tests must pass on a fresh clone without `.env`:** register `src/test/setup.ts` in `vite.config.ts` under `test.setupFiles` (array; keep existing `environment`/`include`) and call `vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:3000/api')` there so `env.ts` validation sees a valid URL before test modules import it (never call real network requests to it — `fetch` is stubbed per test). Test missing/invalid URL validation in `env.test.ts` via `vi.stubEnv` + `vi.resetModules()` + dynamic `await import(...)` (or lazy `getApiBaseUrl()` function) and restore with `vi.unstubAllEnvs()` in `afterEach`.
- Pure tests (`domain/`, `model/`, `shared/`) need no DOM router/providers; render tests must use `src/test/renderWithProviders.tsx` (fresh `QueryClient` with retries disabled per test so cache never leaks between tests, `MemoryRouter` with `initialEntries` for URL tests) and follow the React 19 `act` environment setup in **Testing quirks**.
- Cover at minimum: Monday/month/year boundary math without UTC shift; fixed-slot `visibleCount` boundary cases (exact fit, +1 overflow, footer reserve, zero/one-card tiny edge, no oscillation); `+N more` popover overflow items and auto-close on last hidden item; calendar remove preserving catalog cache; dirty-only PATCH payload (`description: null` clears, no `{}` body); `409` duplicate and `400` field error mapping. When rule-B backend lands, add schedule-only vs shared-content invalidation tests.

### Git naming cross-check

- Follow the Git/PR rules above exactly: branch `feature/<short-kebab-case>`, commit `<type>/<subject>` with a **slash** (`feat/week-grid`, `fix/slot-overflow`), imperative subject ≤ 72 chars, no trailing period. Do **not** use Conventional Commits colon format (`feat: ...`) — `ship-pr` in this repo expects `<type>/<subject>`. `AGENTS.md` is tracked project documentation, not tooling noise, so include it via explicit `git add -- AGENTS.md` when committing architecture rule updates.
