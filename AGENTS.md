# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Commands

- `bun install` — dependencies (never npm/npx).
- `bun run dev` — Vite dev server on port 3000.
- `bun run lint` — `tsc --noEmit` (test files are excluded in `tsconfig.json`).
- `bun test` — unit tests (`src/**/*.test.ts`), currently the bulk time estimator.
- `bun run build` — production bundle into `dist/`. Deploy config is `vercel.json`.

## Architecture notes

- **Bake runtime** (`src/hooks/useBakeRuntime.ts`): the open step and the interval timer of the bake in progress live in one hook in `App.tsx`, persisted under the `ferment_bake_runtime` localStorage key and derived from a stored deadline (`timerEndsAt`), never from a decrementing counter. `NowScreen` and `ActiveTrackerTab` both read that one controller, so the phone surface and the wizard can never disagree about the step or the time left. `ferment_active_session` stays a pure bake record: it is what the log exporter ships, so runtime state must not be added to it.
- **Three screens** (`App.tsx`, `PRIMARY_TABS`): Plan (`plan`, the calculator with water temp inline via `WaterTempInline`), Bake (`bake`, `NowScreen` on every screen size) and Log (`log`). Everything else is a sub-screen in `SUB_SCREENS` with a Back link to its parent: `tracker` and `bulk-o-matic` under Bake, `ddt`, `recipe` and `references` (Help, also the header book icon) under Plan. Old hashes `calculator` and `now` map through `LEGACY_TABS`. Cold-launching below the `md` breakpoint (767px) with a bake in progress lands on Bake. Keep screens short: explanations go behind an `InfoTip` (ⓘ), not in body text.
- **No keyboard on mobile bake surfaces**: `index.html` sets `user-scalable=no`, so any focused input below 16px font size triggers iOS auto-zoom at the counter. `NowScreen` therefore uses only buttons and range inputs; keep it that way.

- **Bulk time estimator** (`src/utils/bulkTimeEstimator.ts`): hours to a target rise from dough temp and starter %, built on TSJ Appendix 6 measured timetables (66-74F x 5-20%, 75% and 100% rise). Exact inside that grid, scaled by a fitted formula outside it and flagged. The starter speed factor is the median of actual/predicted over the last five completed logged bakes. Sources and the fit: `docs/2026-11-26-fermentation-tables-research.md`. The tests pin all 20 grid points; change the table only from a new TSJ source.

## Sharp edges

- `public/sw.js` serves the JS/CSS bundle cache-first under `CACHE_NAME`. Bump that name whenever the app shell changes, or an installed home-screen app keeps serving the previous shell.
- `main.tsx` registers the service worker only in `import.meta.env.PROD`; offline behaviour must be verified against `bun run build` + `vite preview`, not the dev server.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
- **Plan recipe** (`src/utils/recipe.ts`, tests in `recipe.test.ts`): anchored to the house baseline at 20% starter: 450 g bread flour, 50 g whole wheat, 100 g starter at 70% hydration, 375 g water (74.5% true hydration). Other starter % keep that total flour and total water (starter's included), so the dough size never changes. Salt is a % of the flour added (bread + whole wheat, not the starter's; default 2% = 10.0 g at baseline, shown to one decimal), so it rises slightly as starter % falls. Starter % is starter / added flour, the convention of Tom's timetables. Base flour, water, salt, starter hydration and whole wheat % are adjustable in Fine-tune and persisted. Plan solves either way: set the bulk hours (starter % from `suggestStarterPct`) or set the starter % (hours estimated).
- **UI SDK** (`@ui-sdk/react` + `@ui-sdk/core`, pinned exactly, beta): used only for parts `src/components/ui/` lacks; today that is Collapsible (Plan fine-tune, DDT mixer friction, formula breakdown and tips). Read `node_modules/@ui-sdk/react/docs/llms.txt` before adding a part. `@ui-sdk/core/web.css` is not imported; style through `data-slot` selectors in `src/index.css`. Keep the local `ui/` parts; never migrate them without Chris's OK.
- **Monochrome**: `src/index.css` maps every Tailwind colour scale to grays (`@theme`, with a `.dark` override so solid fills are black in light mode and white in dark). Use `bg-amber-600 text-white dark:text-stone-950` for a solid fill; never pair a solid chromatic fill with `text-stone-950` alone.

## Swarm ownership & done contract

- **Ownership tracks (for parallel `/swarm` runs):**
  - `src/components/`, `src/index.css`: UI screens and monochrome styling (do not edit `src/hooks/useBakeRuntime.ts` or `src/utils/` without `@coordinator` sign-off; keep `NowScreen` keyboard-free on mobile).
  - `src/utils/`: fermentation math, recipe calculations, and `*.test.ts` (keep all 20 TSJ grid points pinned unless a new TSJ source is supplied).
  - `src/hooks/`, `src/lib/`, `src/App.tsx`, `src/main.tsx`: bake runtime, persistence, and tab routing (one worker or `@coordinator` only; never mix runtime timer state into `ferment_active_session`).
  - `public/sw.js`, `public/manifest.webmanifest`: PWA shell and cache (bump `CACHE_NAME` whenever app shell changes).
- **Done means:**
  - `bun run lint`, `bun test`, and `bun run build` all pass.
  - Every finding or change cites repo-relative paths and 1-based line numbers; unverified checks are marked `not measured`.
  - Post `@verifier [done]` with a summary under 15 lines; for writing swarms, run `@verifier` on a different model family than the workers.
- **Never:** push, deploy, touch `.env*`, run `npm`/`npx`, edit outside owned paths, or migrate `src/components/ui/` without Chris's OK.
