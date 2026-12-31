# One dev build with dev flags

Decided (user): there is a dev build with dev flags for these features, and the production build has no way to turn them on. This reverses "no dev flags in `src/`" (`.claude/rules/architecture.md`) and the variants rule (`.claude/rules/dev-tooling.md`); the rules are not changed yet.

Today: two variants, `bench` and `agent-log`, plus the normal build. The approved `storybook` variant is not built.

## Proposal (Claude, not agreed)

- One `dev` variant replaces `bench` and `agent-log`, and flags chosen at start switch each feature on.
- The normal bundle keeps none of that code, proven by `npm run check:release`.
- It can be built in release mode, so timings stay realistic.

## Open

- Variant with flags (the proposal), or flags that only work in a debug build?
- Whether `storybook` joins the same dev build.
