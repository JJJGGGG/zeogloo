# Build variants

> **Status: implemented** for `dev`. `e2e` and `storybook` are still planned.

## Rule

No dev flags in `src/`. Dev- or test-only behavior is a build variant.

## Why

- **Dev code never ships:** variant files are never in a release bundle.
- **`src/` never knows fakes exist:** the app code imports the real adapter; the swap happens in the bundler.
- **No dev branches in `src/`:** the app code has no `if (flag)` paths for dev behavior; it lives in the replacement files.
- **Release bundles are never swapped:** the resolver swaps only when Metro builds a dev bundle, so a release build with `BUILD_VARIANT` set still gets the real files. No variant can run in release mode.

## How

- `metro.config.js` takes `BUILD_VARIANT`, or `dev` when it is unset. The resolver swaps only in a development bundle, so a release is always the normal app. An empty `BUILD_VARIANT` means the normal app in development too.
- `scripts/variant-swaps.js` holds the `SWAPS` map per variant: real file path → replacement file path, relative to the project root. `metro.config.js` reads it, and `scripts/variant-swaps.test.ts` checks every path exists and passes the resolver's startup checks, so `npm test` catches a stale entry.
- `createVariantSwap` (`scripts/variant-resolver.js`, unit-tested) builds the swap. `resolver.resolveRequest` resolves the request normally first, then swaps by the **resolved file path**. Matching on the resolved path catches `@/` aliases and relative imports alike.
- The build fails on:
  - an unknown `BUILD_VARIANT`;
  - a swap whose real file is outside `src/utils/`, whose replacement is outside `variants/<name>/`, or that names a missing file;
  - a replacement that imports the module it replaces (in a dev bundle; see below).

Shape of an entry (the real table is in `scripts/variant-swaps.js`):

```js
dev: { 'src/utils/whisper/transcription-tap.ts': 'variants/dev/transcription-tap.ts' },
```

## Running a variant

- Development bundles use the `dev` variant by default, including `npm start`, `npm run android`, `npm run android:arm64` and `npm run ios`. Variants are JS-only, so the dev client already on the phone runs them; no native rebuild.
- The flags go in `.env` (see `.env.example`), and any value not listed below leaves one off. With none on, the app behaves as the normal app and only the drawer says `DEV`.
- After changing a flag, restart with `npm start`, which clears the Metro cache.
- `BUILD_VARIANT= npx expo start --clear` runs the normal app.

## Replacement files

- They live in `variants/<name>/`, outside `src/`.
- An adapter replacement has the same exports as the real `src/utils/` adapter it replaces, each typed as `typeof Real.x` (`import type * as Real from '@/utils/…'`), so the type check fails if the real adapter's API changes.
- A replacement never value-imports the module it replaces: the resolver would swap that import to the replacement itself, so the build fails instead. `import type` is fine, since it is erased before bundling.
- Each contains a marker string (`export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_<NAME>__'`) for the release check.
- Every variant swaps `src/utils/build-label.ts`, so the drawer's version line names it (`scripts/variant-swaps.test.ts` checks it). A variant that replaces the app entry, such as the planned `storybook`, swaps it too, even though it never shows the drawer.

## Seams

When the normal app has no adapter to swap, a small seam goes in `src/utils/` first: a module whose normal version does the normal-app behavior, often nothing.

- `src/utils/whisper/transcription-tap.ts`: `tapTranscription(audio, transcription)`, called by the Whisper adapter after each transcription. Normal: does nothing.
- `src/utils/llama/run-completion.ts`: `runCompletion(context, messages, grammar, complete)`, which the llama adapter runs each model call through. Normal: only calls `complete()`.
- `src/utils/build-label.ts`: `getBuildLabel()`. Normal: `null`. The `dev` variant returns `DEV` and its active flags, such as `DEV · LOG` or `DEV · LOG-FULL`. `getVersionInfo()` in `src/utils/app-version.ts` adds it to the version and build number (`expo-constants`: `version` and `android.versionCode` in `app.json`); the drawer layout passes that to `DrawerFooter`, which shows "Versión 1.0.0 (1)" and appends " · DEV" in a variant build. The label is a dev-only name, so it isn't translated.

## Guardrails

- **Swap targets:** swaps only target `src/utils/` adapters (enforced by the resolver), plus the app entry for the future `storybook` variant.
- **Lint (`eslint.config.js`):**
  - `src/` may not read `BUILD_VARIANT` or import from `variants/`.
  - `variants/` may import types from anywhere in `src/`, but values only from `VARIANT_VALUE_IMPORTS`, an allowlist of pure, non-native modules (today `utils/whisper/benchmark-clip-format` and `utils/audio/pad-pcm`).
- **Release check:** `npm run check:release` exports the Android release bundle with `BUILD_VARIANT=dev` set (no Hermes bytecode, so strings stay greppable) and fails if any marker string is in it, which proves a release ignores the variant. CI runs it on pull requests to `main` and `release`. `bash scripts/check-release-bundle.sh <dir>` checks an existing export instead.
- **Metro cache:** `npm start` clears the Metro cache, so a changed flag and another variant take effect.

## Variants

- **`dev`:** development behavior inside the normal screens, one flag each:
  - `EXPO_PUBLIC_DEV_ENABLE_LOG`: `answers` logs each model call's answer, total time, and llama.rn's timings (prompt tokens read and reused, tokens written); `full` also logs its grammar and full formatted prompt (chat template).
  - `EXPO_PUBLIC_DEV_ENABLE_RECORD`: `true` records clips for the Whisper benchmark (`docs/benchmarks/whisper-benchmark.md`). The transcription tap saves each recording and its transcription, and the model is skipped: every message gets the fixed "not an expense" reply ("No te puedo ayudar con eso."), so no draft locks the next recording and nothing is logged by `LOG`. A failed save shows the normal error banner.
- **`e2e`** (planned): Maestro fakes.
- **`storybook`** (planned): a lookbook of the design system, swapping the app entry. Approved as a dev-only view (see `.claude/rules/dev-tooling.md`).
