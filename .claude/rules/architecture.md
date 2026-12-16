# Architecture

Feature-first: each domain lives in src/features/<domain>/. Routes in src/app/ compose features: they may call a feature's public hooks and pass the results to its components; no logic, no data access.

## Decisions
- **Decision:** Code is organized feature-first ("screaming" architecture): each domain lives in `src/features/<domain>/` with model, repository, service, hooks, components and an `index.ts` public API.
  - **Why:** Business logic mixed into components and hooks was hard to test and got more cluttered with each change; grouping by domain keeps each change, and each Claude Code session, inside one folder. Top-level layer folders (models/, services/, repositories/) were rejected because they scatter one domain across the tree.
- **Decision:** TanStack Query is the only way React reads and writes data.
  - **Why:** useEffect-based data hooks need manual loading/error state and manual refetch, with no caching; Drizzle `useLiveQuery` builds queries inside hooks, bypassing the repositories.
  - **Implications:** UI gets data only through hooks.
- **Decision:** Queries never poll or refetch on their own (`staleTime: Infinity` in `src/hooks/QueryProvider.tsx`); every write invalidates the query keys it changes.
  - **Why:** The data is local and changes only through the app's own mutations; the 1-second polling the app used before the refactor was removed on purpose.
  - **Implications:** A write that skips the invalidation leaves screens stale with no error.
- **Decision:** Features depend on each other in one direction, through `index.ts` only (or `model.ts` from pure code, see below), and each table has one owner feature.
  - **Why:** Event buses between features were rejected because they hide dependencies instead of removing cycles.
  - **Implications:** Boundaries are enforced by `eslint-plugin-boundaries` and file-level lint rules.
- **Decision:** Pure code outside a feature (such as the agent definition and the evals) imports the feature's `model.ts` instead of its `index.ts`.
  - **Why:** `index.ts` also exports components, which load React Native, and the desktop evals run under tsx, which can't load it.
  - **Implications:** Lint allows both files as entry points, so `model.ts` must stay free of React and platform imports.
- **Decision:** A service that needs native engines loaded asynchronously is built by its feature's provider once the engines exist, not by `container.ts`.
  - **Why:** `container.ts` builds services synchronously at startup, before the models have downloaded and loaded.
  - **Implications:**
    - Today this applies only to the agent: `features/agent/provider.tsx` builds the agent service after Whisper and the LLM load, and the `(app)` layout's setup gate keeps the app on the setup screen until then.
    - Its other dependencies (the clock, the language setting) are passed in as parameters, like any service. Saving a draft goes through the movements feature's `useRecordMovement` in `hooks.ts`, not through the agent service.
- **Decision:** The root layout (`src/app/_layout.tsx`) holds only the app-wide providers and renders `<Slot />`; the `(app)` group layout (`src/app/(app)/_layout.tsx`) is app bootstrap, so it may do more than compose: hide the splash screen, run the database migrations and pass the model status to `SetupGate`.
  - **Why:** `useAgentModels()` reads the context `AgentProvider` creates, so it must be called by a layout below the providers; that layout combines the migrations hook with the agent's model status, and no other folder may import both.
  - **Implications:**
    - `SetupGate` (`src/components/ui/setup-gate.tsx`) is a pure component that gets the migrations result and both model statuses as props and builds the setup steps.
    - The `(app)` group adds no URL segment, so moving the routes under it changed no URL.
- **Decision:** Route files in `src/app` declare one component, the default-exported screen or layout.
  - **Why:** Routes stay composition only, and their pieces can be tested without the router, as `DrawerFooter` is.
  - **Implications:**
    - Other components live in their own files and are imported.
    - Route files export nothing else except Expo Router's special exports (`ErrorBoundary`, `unstable_settings`, etc.).
    - `react/no-multi-comp` enforces the one-component part for `src/app/**` in `eslint.config.js`; the exports part is checked only in review.
- **Decision:** The components a route file moves out (the app shell: `RootStack`, `SetupGate`, `DrawerContent`, `DrawerFooter`) live in `src/components/ui/` and get settings and status as props.
  - **Why:** `ui`'s lint boundaries already keep them free of features and providers, so no new folder or lint element is needed.
  - **Implications:**
    - Unlike the rest of `ui`, they may name routes (`RootStack`'s screen names) and app copy (`SetupGate`'s setup steps), so renaming a route means editing them too.
- **Decision:** No dev flags in `src/`: dev- or test-only behavior is a build variant; see `docs/build-variants.md`.
  - **Why:** Dev code never ships, `src/` never knows fakes exist and has no dev branches, and a variant can be a release-like build, which `__DEV__`-gated flags can't.

## Inside a feature
- model.ts: domain types and pure functions. No React, no Drizzle, no expo-*, no I/O.
- repository.ts: the only file that imports db/ or drizzle-orm. Exports an interface (MovementRepository) and a factory (createMovementRepository(db)). Returns models, never rows. No business rules.
- repository.fake.ts: in-memory implementation of the interface, for tests.
- service.ts: business rules, one method per use case, named as a user would say it (record, contribute, markBought). Receives repositories, other features' services, the clock and id generation as parameters. Imports the repository interface with `import type` only.
- hooks.ts: TanStack Query. A query hook calls one service method; a mutation hook calls one and invalidates every key it affects. Keys come from src/hooks/queryKeys.ts, services from useServices(). No business logic.
- components/: render and handle events. Data from the feature's hooks only.
- index.ts: the public API: types, hooks, components, and the factories container.ts needs. Outside the feature, import only from index.ts (or model.ts from pure code). The factories are for container.ts only.
- Never import the feature's own index.ts from inside the feature (creates cycles); import the file directly.

## Between features
- Each table has exactly one owner feature. Only that feature's repository reads or writes it.
- Dependency direction (an arrow means "may import from its index.ts"):
  summary → savings, recurring-expenses, planned-purchases → movements
  agent → movements
- A feature that needs another's data or actions receives that feature's service as a dependency (createSavingService({ savings, movements })). Never its repository.
- summary may have a read-only repository that joins tables for dashboards. Writes always go through the owner.
- If two features need each other, stop and ask: the shared part belongs in domain/, or they are one feature.
- A screen that shows several features composes their components in src/app/. Features never import each other's components.

## Shared code
- src/domain/: shared kernel (money, dates, language). Pure and small. Logic used by one feature belongs in that feature. Every folder may import it.
- src/components/ui/: design system, domain-free, plus the app-shell components moved out of route files (see the app-shell decision above).
- src/hooks/: app-wide providers, the database migrations hook and queryKeys.ts. services.ts holds the context and useServices(). ServicesProvider.tsx and use-database-migrations.ts are the two files that may import db/client; ServicesProvider.tsx is the only one that imports container.ts.
- src/container.ts: composition root. createServices(db) builds every repository and service. Never imports db/client.
- src/utils/: platform adapters and their pure helpers (audio, clock, files, links from outside the app, llama, settings storage, whisper).
- src/db/, src/theme/, src/i18n/, src/config/: unchanged.
- Screen-level flow tests live in __tests__/ at the repo root, because expo-router treats test files in src/app/ as routes. They go through the screen's route entry so they survive refactors underneath. Component tests live next to the component (see `code-style.md`, "Testable by design").
