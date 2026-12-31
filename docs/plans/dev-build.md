# One dev build with dev flags

Decided (user): there is a dev build with dev flags for these features, and the production build has no way to turn them on. This reverses "no dev flags in `src/`" (`.claude/rules/architecture.md`) and the variants rule (`.claude/rules/dev-tooling.md`); the rules are not changed yet.

Today: two variants, `bench` and `agent-log`, plus the normal build. The approved `storybook` variant is not built.

## Agreed (user)

- One `dev` variant replaces `bench` and `agent-log`, and flags chosen at start switch each feature on.
- The dev variant is the default when developing: `npm run android` builds with `--variant dev`.
- The normal bundle keeps none of that code.
- Further details are checked later.

## To check later (Claude's notes)

- A production release must be built without the variant, and `npm run check:release` must keep proving it.
- Which other scripts default to `dev` (`start`, `android:arm64`, `ios`).
- Recording clips skips the agent, so its flag leaves logs and timings with nothing to show.
- Whether `storybook` joins the dev build.
- The rules that say otherwise are changed when this is built.
