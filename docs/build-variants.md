# Build variants

> **Status: implemented** for `bench` and `agent-log`. `e2e` and `storybook` are still planned.

## Rule

No dev flags in `src/`. Dev- or test-only behavior is a build variant.

## Why

- **Dev code never ships:** a release build is built without a variant, so variant files are never in its bundle.
- **`src/` never knows fakes exist:** the app code imports the real adapter; the swap happens in the bundler.
- **No dev branches in `src/`:** the app code has no `if (flag)` paths for dev behavior; it lives in the replacement files.
- **Release-like dev builds:** a variant can be built in release mode (`__DEV__` false, production performance), which `__DEV__`-gated flags can't, since they turn off in exactly those builds.

## How

- `BUILD_VARIANT` unset means the normal app: `metro.config.js` leaves Metro's resolver untouched.
- `scripts/variant-swaps.js` holds the `SWAPS` map per variant: real file path → replacement file path, relative to the project root. `metro.config.js` reads it, and `scripts/variant-swaps.test.ts` checks every path exists and passes the resolver's startup checks, so `npm test` catches a stale entry.
- `createVariantSwap` (`scripts/variant-resolver.js`, unit-tested) builds the swap. `resolver.resolveRequest` resolves the request normally first, then swaps by the **resolved file path**. Matching on the resolved path catches `@/` aliases and relative imports alike.
- The build fails on:
  - an unknown `BUILD_VARIANT`;
  - a swap whose real file is outside `src/utils/`, whose replacement is outside `variants/<name>/`, or that names a missing file;
  - a replacement that imports the module it replaces (see below).

Shape of an entry (the real table is in `scripts/variant-swaps.js`):

```js
bench: { 'src/utils/whisper/transcription-tap.ts': 'variants/bench/transcription-tap.ts' },
```

## Running a variant

- `npm run start:bench` or `npm run start:agent-log` starts the dev server with the variant and a cleared Metro cache. Variants are JS-only, so the dev client already on the phone runs them; no native rebuild.
- `npm start` is the normal app.

## Replacement files

- They live in `variants/<name>/`, outside `src/`.
- An adapter replacement has the same exports as the real `src/utils/` adapter it replaces, each typed as `typeof Real.x` (`import type * as Real from '@/utils/…'`), so the type check fails if the real adapter's API changes.
- A replacement never value-imports the module it replaces: the resolver would swap that import to the replacement itself, so the build fails instead. `import type` is fine, since it is erased before bundling.
- Each contains a marker string (`export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_<NAME>__'`) for the release check.
- Every variant swaps `src/utils/build-label.ts`, so the drawer's version line names it (`scripts/variant-swaps.test.ts` checks it). A variant that replaces the app entry, such as the planned `storybook`, swaps it too, even though it never shows the drawer.

## Seams

When the normal app has no adapter to swap, a small seam goes in `src/utils/` first: a module whose normal version does the normal-app behavior, often nothing.

- `src/utils/whisper/transcription-tap.ts`: `tapTranscription(audio, transcription)`, called by the Whisper adapter after each transcription. Normal: does nothing.
- `src/utils/llama/request-log.ts`: `logAgentRequest(context, messages, tools)`, awaited by the llama adapter before each completion. Normal: logs nothing.
- `src/utils/build-label.ts`: `getBuildLabel()`. Normal: `null`. Each variant returns its name in capitals (`BENCH`, `AGENT-LOG`). `getVersionInfo()` in `src/utils/app-version.ts` adds it to the version and build number (`expo-constants`: `version` and `android.versionCode` in `app.json`); the drawer layout passes that to `DrawerFooter`, which shows "Versión 1.0.0 (1)" and appends " · BENCH" in a variant build. The label is a dev-only name, so it isn't translated.

## Guardrails

- **Swap targets:** swaps only target `src/utils/` adapters (enforced by the resolver), plus the app entry for the future `storybook` variant.
- **Lint (`eslint.config.js`):**
  - `src/` may not read `BUILD_VARIANT` or import from `variants/`.
  - `variants/` may import types from anywhere in `src/`, but values only from `VARIANT_VALUE_IMPORTS`, an allowlist of pure, non-native modules (today `utils/whisper/benchmark-clip-format` and `utils/audio/pad-pcm`).
- **Release check:** `npm run check:release` exports the normal Android bundle (no Hermes bytecode, so strings stay greppable) and fails if any marker string is in it. `bash scripts/check-release-bundle.sh <dir>` checks an existing export instead.
- **Metro cache:** variant scripts clear the Metro cache, as a precaution so nothing cached from another variant is reused.

## Variants

- **`bench`:** records clips for the Whisper benchmark (`docs/benchmarks/whisper-benchmark.md`). The transcription tap saves each recording and its transcription, and a stub language model skips the agent: every message gets the fixed "not an expense" reply ("No te puedo ayudar con eso."), so no draft locks the next recording. A failed save shows the normal error banner. Replaced `EXPO_PUBLIC_WHISPER_BENCHMARK_RECORDING`.
- **`agent-log`:** logs the grammar and the full formatted prompt (chat template) of each agent call, with the agent otherwise normal. Replaced `EXPO_PUBLIC_LOG_AGENT_TOOLS` and `EXPO_PUBLIC_LOG_AGENT_PROMPT`. It is separate from `bench` because `bench` skips the agent, so its logs would never print there.
- **`e2e`** (planned): Maestro fakes.
- **`storybook`** (planned): a lookbook of the design system, swapping the app entry. Approved as a dev-only view (see `.claude/rules/dev-tooling.md`).
