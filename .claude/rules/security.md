# Security

The `security-reviewer` agent checks these rules. How to work with secrets is in `docs/security.md`.

## Decisions

- **Decision:** Secrets are never in the repo.
  - **Why:** A secret that reaches a commit counts as leaked.
  - **Implications:**
    - Five layers guard this: the `PreToolUse` hook `.claude/hooks/block-env-files.mjs` (blocks file tools on any `.env*` file except `.env.example`), the deny rules in `.claude/settings.json` (env files, signing keys, credentials files, `~/.aws`, `~/.ssh`), `.gitignore` (`.env`, `.env.*` except `.env.example`, `.envrc`, signing keys, credentials files) the gitleaks pre-commit hook `.husky/pre-commit` with `.gitleaks.toml`, and the gitleaks scan in the `checks` CI job.
    - The pre-commit hook can be skipped with `--no-verify` and doesn't run for every way of creating a commit, so the `checks` job in CI also scans the full history with gitleaks, which closes that gap; GitHub secret scanning with push protection is on (a GitHub setting, not enforced by the repo; checked 2026-12-11), so a push with a supported token format is blocked unless the pusher bypasses it, and a bypassed secret counts as leaked.
    - The deny rules list env file names explicitly; for file tools they are a second layer behind the hook, and for Bash they are the only one, so a new env file name must be added to the Bash, Read and Edit patterns and to `SAMPLE_ENV_NAMES` in the hook, which its Grep `glob` check relies on.
    - Never read env files through the shell, even where the deny patterns don't catch the command.
    - Restart Claude Code after changing `.claude/settings.json` or `.claude/agents/`, so the change is sure to be loaded.
    - Nothing secret goes behind the `EXPO_PUBLIC_` prefix, which is inlined into the app bundle, and new environment variables go into `.env.example` with non-secret example values or placeholders.

- **From decision:** Everything runs on the device, and the only network use is the one-time model download (`project-decisions.md`).
  - **Implications:**
    - In release builds, voice audio, transcripts, names and amounts are never logged and never leave the device; the exceptions are logs behind `__DEV__`, the `dev` variant's logs, and the clips it saves for the developer to pull with adb.
    - `src/` and `variants/` use the network only for the model download, over HTTPS, and include no analytics.

- **From decision:** The agent never saves data (`project-decisions.md`).
  - **Implications:** Only the user's confirmation on the card saves.

- **Decision:** Zeogloo allows no Android backup and no device-to-device transfer; the data stays only on the phone. (user)
  - **Why:** The user's financial data never leaves the phone.
  - **Implications:**
    - Not enforced yet: `app.json` doesn't set `allowBackup`, and the fix goes in a separate `fix/` branch.
    - That branch sets `allowBackup` to false and verifies on a build whether this alone blocks device-to-device transfer on Android 12+; the user believes it doesn't and that `dataExtractionRules` are needed.

- **Decision:** Each model the app downloads is pinned to a Hugging Face commit, and the app checks the file's exact size every time it loads it.
  - **Why:** A change to a repo's `main` must not replace a model the app loads, and the size check rejects a cut download.
  - **Implications:**
    - Commit, size and SHA-256 are in `src/config/app-config.ts`, and a change to a model or its commit needs `npm run check:models`, which compares all three with Hugging Face over the network, so it is not part of `npm test`.
    - A file of another size is deleted before it is loaded, and it is downloaded again the next time.
    - The app doesn't check the SHA-256, so a different file of the same size would load; that check is left to SCRUM-75 (priority Low) because it is too expensive for now. (user)
    - The `expo-crypto` page for SDK 58 documents only whole-buffer hashing (`digest`, `digestStringAsync`), with no file or chunked API, so hashing a model in the app needs another approach (not checked on a phone).
    - `evals/whisper/whisper.eval.ts` builds its URLs with `whisperModelUrl`, so the models it downloads come from the same commit; it checks the SHA-256 of the app's model when it downloads it, and files already in `evals/models/` are not downloaded again or checked.
    - The speech model is a community conversion (`adebimpe1/parakeet-ultra-ggml`), not an upload by Moondream or NVIDIA; the user accepted it on 2027-01-01 after being told.
    - `npm install` downloads whisper.rn's prebuilt native libraries from its GitHub release and checks their SHA-256 against a list in the npm package, which the lockfile pins.
    - The manual Qwen download in `evals/README.md` repeats the commit by hand, so a change to the Qwen commit needs that URL updated too.

- **Decision:** A link from outside the app can only open Home; every other link is blocked unless it is added to an allowlist. (user)
  - **Why:** A web page or another app has no reason to open the app's screens, some of which show saved names and amounts.
  - **Implications:**
    - `src/app/+native-intent.ts` sends every outside link through `redirectExternalLink` (`src/utils/links/external-link.ts`), which holds the list; the app's own navigation doesn't go through it.
    - A feature that needs a link from outside, such as a widget or a shortcut, adds it to the list with the screen it opens.
    - A blocked link opens Home when it launches the app and does nothing while the app is running.

## Known issues

- `confirmDraft` in `src/features/agent/hooks.ts` logs save errors in all builds, and those errors may include the query parameters (name, amount). Drizzle's `DrizzleQueryError` carries them, but in the installed version the `expo-sqlite` driver appears not to throw it (from reading the code, not run), and what the native error contains has not been checked. It is fixed in a separate `fix/` branch.
- `useBusyPhase` in the same file also logs agent and recording errors in all builds; what native Whisper and llama errors contain has not been checked, and llama.rn gets the whole transcript in the messages, and its amounts again in the expense agent's grammar.
- The security review skips `*.test.ts` and `*.test.tsx` files, but expo-router would load one placed under `src/app/` as a route and bundle it; none exists today. Not fixed and not accepted yet.

## Open items

- iOS backup is not covered by the Android decision above: iCloud and computer backups may include the database; not checked on a build.

## Accepted risks

- **Decision:** The Claude Code guardrails keep the gaps listed below; they are not closed for now.
  - **Why:** Closing them costs more (a sandbox for every shell command, home-wide rules, tooling of its own) than the risk is worth while local env files hold only non-secret settings.
  - **Implications:**
    - Bash can still read env and key files despite the deny rules and the hook.
    - Against that, the protection is that local `.env` files hold only non-secret settings, `.gitignore` keeps env files out of commits, and the gitleaks pre-commit hook catches known token formats and some high-entropy values.
    - The env hook sees only a tool's arguments, so a Grep or Glob over a whole directory depends on the tool skipping hidden and gitignored files; only the hook's unit tests cover the argument checks.
    - The env hook fails closed only when it runs: if `node` is missing or the script doesn't load, the tool call proceeds and only the deny rules remain.
    - The env hook allows a Grep `glob` that holds several patterns, such as `*.ts *.local`, because it reads it as one; whether the Grep tool splits such a value has not been verified; accepted by the user until it is fixed in Lontrama and copied over, so both hooks stay identical.
    - Glob patterns are blocked only when a path segment literally starts with `.env`, so a pattern like `.e*` can list env file names, but not their contents.
    - The signing-key and credentials-file deny rules (`**/*.pem` and the rest) cover only the repo, because Claude Code asks before reading outside the project and `~/.aws` and `~/.ssh` are denied.
    - The reviewer agents' read-only command list is an instruction only, because the agent `tools:` frontmatter can't restrict Bash commands.
    - The lint hook (`.claude/hooks/lint-file.mjs`) lints an edited `eslint.config.js`, which runs it at once, so review changes to it and to the hooks before continuing.
    - The lint hook doesn't check that a file is inside the project, lets an edit through if its input is malformed, and has no tests; hardening it is a later step.

- **Decision:** The Bash deny patterns stay broad, although they also block some harmless commands, such as a search whose text ends in `.env`. (user)
  - **Why:** The user accepts that friction.
