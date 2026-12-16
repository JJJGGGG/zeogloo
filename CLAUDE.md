# Zeogloo

A privacy-focused personal finance app. It records the user's movements (income and expenses, including by voice), tracks savings, recurring expenses and planned purchases, and shows the user's finances through balances, dashboards and projections. Everything runs locally: no account, no cloud, and the data never leaves the phone.

Stack: Expo SDK v58, expo-router, react-native-paper, Drizzle (SQLite), `whisper.rn` (speech to text) and `llama.rn` (local LLM).

## Commands

- `npm start`: start the Expo dev server.
- `npm run android:arm64`: build and run on an arm64 phone (the fast dev build; see `docs/contributing.md`).
- `npm run android`: build and run for every Android architecture (fallback; see `docs/contributing.md`).
- `npm run ios`: build and run on iOS.
- `npm run start:bench` / `npm run start:agent-log`: dev server with a build variant (see `docs/` build-variants design).
- `npm test`: run the Claude Code hook tests, then the Jest tests.
- `npx tsc --noEmit`: type-check.
- `npm run lint`: run the Expo lint.
- `npm run check:release`: prove no variant code is in the normal bundle.
- `npm run eval:agent`: run the agent evals (see `evals/README.md`).

## Repository map

- `src/app/`: screens and routes (expo-router).
- `src/features/`: one folder per domain (today movements and agent; planned: savings, recurring-expenses, planned-purchases, summary). Each holds model.ts, repository.ts, service.ts, hooks.ts, components/ and index.ts, its public API.
- `src/domain/`: shared kernel: money, dates, language. Pure and small; every folder may import it.
- `src/components/ui/`: the shared design system components. Domain-free: settings such as language and the mask come in as props.
- `src/theme/`: design tokens and the Paper and navigation themes.
- `src/i18n/`: UI copy (`es.ts` is the source, `en.ts` mirrors it).
- `src/db/`: Drizzle client and schema; migrations are in `drizzle/`.
- `src/hooks/`: app-wide providers (settings, query client, services), the database migrations hook and query keys.
- `src/utils/`: platform adapters and their pure helpers (audio, clock, files, links from outside the app, llama, settings storage, whisper). Build variants swap some of these files at bundle time.
- `src/config/`: app configuration (model names, database name).
- `src/container.ts`: builds every repository and service (composition root), except the agent's (see `.claude/rules/architecture.md`).
- `src/test/`: test fixtures and helpers.
- `__tests__/`: screen-level flow tests (outside src/app/ so expo-router doesn't load them).
- `evals/`: agent evaluation cases and runner.

## Architecture

Feature-first: `src/features/<domain>/` holds everything for one domain. Inside a feature, imports go one way: components/ → hooks.ts → service.ts → repository.ts → db/, and every file may import model.ts.
Features use each other only through `index.ts` (or `model.ts` from pure code), in one direction:
summary → savings, recurring-expenses, planned-purchases → movements; agent → movements.
Routes in `src/app/` compose features: they may call a feature's public hooks and pass the results to its components, with no logic and no data access.
Details: `.claude/rules/architecture.md`. Code rules: `.claude/rules/code-style.md`.

## Before finishing any change

- `npm run lint`, `npx tsc --noEmit` and `npm test` pass, with no new warnings in files you touched.
- Run the `clean-code-reviewer` agent on every code commit and fix what it reports. Not skippable.
- Run the `security-reviewer` agent on every commit that touches any of the following, and fix what it reports. Not skippable.
  - `src/**` and `drizzle/**`, except `*.test.ts` and `*.test.tsx` files
  - `variants/**`, `metro.config.js`, `scripts/variant-swaps.js`, `scripts/variant-resolver.js`, `scripts/check-release-bundle.sh`, `babel.config.js`
  - `eslint.config.js`, `app.json`, `package.json`, `package-lock.json`, `.env.example`
  - `CLAUDE.md`, `.github/**`, `.claude/**`, `.gitignore`, `.husky/` and the gitleaks config (`.gitleaks.toml`, `.gitleaksignore`)

## Testing and evals

- "Tested" means tested on the phone, plus evals for agent changes.
- `evals/`: only paths and comments may change unless explicitly allowed.

## Docs and decisions

- `docs/` holds longer documentation (design rationale, plans).
- Branch flow, branch naming and checks: `docs/contributing.md`.
- Project decisions live in `.claude/rules/` and follow the format in `.claude/rules/recording-decisions.md`. Rules load automatically, always or by path.
- In summaries, commits and docs, don't present your own choices as the user's decisions; mark them as yours.

## Working rules

- Plan first: read what you need, then show me a short plan (files to create or change, commands to run) and wait for my OK before writing anything.
- Work in small steps, one concern per commit, on a branch created from main and named as in `docs/contributing.md` (`feature/`, `fix/`, `docs/`, `chore/`); a hotfix branches from release. Never push to main or release, never change GitHub repository settings (propose them instead), never run `git push --force`.
- Never read, print or edit `.env` files or anything with real secrets. Use `.env.example` with placeholder values.
- Ask me before adding any dependency that the task or approved plan doesn't name, and before changing a public interface.
- If the same check fails 2 times in a row with the same error, stop and report what you tried. Don't loop.
- Never run evals (`eval:*` scripts or anything that runs a model); I run them and paste the results. The unit tests inside `npm test` are fine.
- Before finishing: follow "Before finishing any change" above.
- End with a summary: what you did, deviations from the plan and why, decisions you took (mark them as yours, not mine), and anything left for me to do by hand.
