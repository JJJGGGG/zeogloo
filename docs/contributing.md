# Contributing

## Branches

- **`main`:** the integration branch. Every change reaches it through a pull request; nobody pushes to it directly.
- **`release`:** stable code only. It moves forward when a version ships.
- **Feature branches:** branch from `main` and name the branch by the kind of change:
  - `feature/…`: new functionality.
  - `fix/…`: bug fixes.
  - `docs/…`: documentation only.
  - `chore/…`: tooling, dependencies, CI, cleanup.

## Flow

1. **Change:** create a branch from `main`, commit, and open a pull request to `main`.
2. **Ship:** open a pull request from `main` to `release`. After it merges, tag the release on `release` (for example `git tag v1.2.0 && git push origin v1.2.0`).
3. **Hotfix:** branch `fix/…` from `release`, open a pull request to `release`, then open a second pull request merging the fix into `main`, so the two branches don't drift apart.

## Branch rules

A GitHub ruleset on `main` and `release`, set by the repo owner, enforces:

- A pull request is required, with 0 required approvals.
- The `checks` job and the `Analyze (javascript-typescript)` job (CodeQL) must pass.
- No force push.
- No branch deletion.
- Nobody can bypass these rules.

## Checks

- **CI:** `.github/workflows/ci.yml` runs on every pull request to `main` and `release`, as one job named `checks`: `npm ci`, `npm run lint`, `npx tsc --noEmit`, `npm test -- --silent`, `npm run check:release` and the gitleaks scan (see "Secret scan in CI" below).
- **CodeQL:** `.github/workflows/codeql.yml` analyzes JavaScript and TypeScript on every pull request to `main` and `release` and weekly, as the job `Analyze (javascript-typescript)`. GitHub's CodeQL "default setup" must stay off, or this workflow won't run.
- **Dependabot:** `.github/dependabot.yml` opens weekly pull requests for npm (minor and patch updates grouped) and for GitHub Actions.
- **Secret scan in CI:** the `checks` job also installs a pinned gitleaks and scans the full history with `.gitleaks.toml`. To bump gitleaks, change `GITLEAKS_VERSION` and `GITLEAKS_SHA256` in `ci.yml`; the hash is the `linux_x64` tarball's SHA-256 from `gitleaks_<version>_checksums.txt` on the gitleaks releases page.
- **Pre-commit hook:** husky (`.husky/pre-commit`) runs gitleaks on the staged changes and rejects commits in which gitleaks detects a secret. It needs the gitleaks binary; see `docs/security.md`.
- **Pre-push hook:** husky (`.husky/pre-push`) runs lint, the type check and the tests before every `git push`. `npm install` sets it up.
- **Bypassing the pre-push hook:** in an emergency, `git push --no-verify` skips it. CI still runs the same checks on the pull request, so a broken push still can't merge. Never bypass the pre-commit hook to get past a gitleaks finding.

## Native builds

- `npm run android:arm64`: build and run on an arm64 phone (64-bit only, much faster since llama.rn's C++ compiles for one architecture). Use it for day-to-day work on a modern phone.
- `npm run android`: build and run for every architecture. Use it for 32-bit phones and the x86/x86_64 emulators.
- Without the script's override, Gradle builds every architecture listed in `reactNativeArchitectures` (generated `android/gradle.properties`), so other builds, such as release builds, are unaffected.

## Build variants

- Dev- or test-only behavior is a build variant, not a flag in `src/`: see `docs/build-variants.md`. Development builds use the `dev` variant by default, whose features are switched on in `.env`.
