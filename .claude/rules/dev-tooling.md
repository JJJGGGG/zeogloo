# Dev tooling

- **Decision:** The app has no separate dev-only views (screens or routes); one is added only when the user explicitly allows it and there is no other way to get the result.
  - **Why:** A dev-tools side of the app is costly to maintain, and dev behavior can usually live inside the normal screens through a build variant.
  - **Implications:**
    - Approved so far: the design-system lookbook, built as the `storybook` build variant (see `docs/build-variants.md`).
- **From decision:** No dev flags in `src/` (`architecture.md`).
  - **Implications:**
    - Dev-only behavior runs inside the normal screens through a build variant's replacement files (`docs/build-variants.md`); there are no `EXPO_PUBLIC_*` dev flags.
    - Current variants: `bench` (Whisper benchmark recording, see `docs/benchmarks/whisper-benchmark.md`) and `agent-log` (agent grammar and prompt logs).
- **Decision:** Benchmarks and evaluators run on the computer under `evals/`.
  - **Why:** Desktop tools can be rerun and tweaked without rebuilding the app.
  - **Implications:**
    - Device-only measures (speed, RAM) are checked by hand on the phone with dev logs and adb.
