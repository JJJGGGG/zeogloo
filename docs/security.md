# Security: handling secrets

The rules themselves are in `.claude/rules/security.md`. This page explains how to work with them.

## Where secrets live

- **The app:** it has no backend and no account, so it needs no secrets to run.
- **Local settings:** a `.env` file copied from `.env.example`, with non-secret settings only. `.gitignore` keeps it out of commits.
- **The repo:** no secrets, ever. Nothing secret goes behind the `EXPO_PUBLIC_` prefix, because it is inlined into the app bundle.

## Layers that keep secrets out of the repo

1. **`.gitignore`:** `.env`, `.env.*` except `.env.example`, `.envrc`, signing keys and certificates (`*.pem`, `*.key`, `*.p8`, `*.p12`, `*.jks`, `*.keystore`, `*.mobileprovision`) and credentials files.
2. **gitleaks pre-commit hook (`.husky/pre-commit`):** scans the staged changes on `git commit` and rejects the commit if it finds a secret. If gitleaks isn't installed, or resolves to a copy inside `node_modules`, the hook blocks the commit.
3. **gitleaks config (`.gitleaks.toml`):** the default gitleaks rules, with no extra rules or allowlists.
4. **gitleaks in CI (`.github/workflows/ci.yml`):** the `checks` job scans the full history of every pull request with a pinned gitleaks version, verified against a hardcoded SHA-256, using `.gitleaks.toml`. It catches commits that skipped the hook.
5. **Claude Code guardrails:** the env-file hook and the deny rules in `.claude/settings.json` (see `.claude/rules/security.md`).

## Installing gitleaks

The hook uses the gitleaks binary, not an npm package. It is tested with **8.30.1**. The hook doesn't check the version.

- Download the release for your platform from <https://github.com/gitleaks/gitleaks/releases> and put `gitleaks` on your `PATH`, or
- `go install github.com/zricethezav/gitleaks/v8@v8.30.1`.

Check it with `gitleaks version`. `go install` puts the binary in `$(go env GOPATH)/bin`, which must be on your `PATH`, and a binary built that way may not report its version number.

## Limits

- `git commit --no-verify` and `HUSKY=0` skip the pre-commit hook, and a `gitleaks:allow` comment makes gitleaks ignore its line. Don't use them to get past a finding; a `gitleaks:allow` comment needs a security review. CI catches a commit that skipped the hook, but only after it is pushed, so treat that secret as leaked (see below).
- Git doesn't run the pre-commit hook for a clean merge, and generally not for a rebase or cherry-pick.
- The CI job scans commits that skipped the hook or that git created without running it. It runs on pull requests, so a secret is caught only after the branch is pushed.
- GitHub secret scanning with push protection was on for the repository when checked on 2026-12-11 through the GitHub API (a GitHub setting, not enforced by the repo). It blocks a push that contains a supported token format, so it covers those commits that skipped the hook before they reach the repo, unless the pusher chooses to bypass it. A bypassed secret counts as leaked. If the setting is turned off, this layer is gone.
- gitleaks finds known token formats, and high-entropy values assigned to secret-looking names (key, token, secret, password…). A random string without that context, or a short or low-entropy password, can get through, so the first protection is still not putting secrets in the repo.

## False positives

The hook only prints how many leaks it found. To see each finding and its fingerprint, run `gitleaks git --staged --redact -v --config .gitleaks.toml`.

If gitleaks flags something that isn't a secret (a test fixture, a hash), add the finding's fingerprint to `.gitleaksignore` and note why in the commit message. Don't add an allowlist to `.gitleaks.toml` for a single finding. Both files need a security review.

## If a secret leaks

A secret that reached a commit counts as leaked, even if the commit was never pushed. Once pushed, assume it has been copied.

1. **Rotate first.** Revoke or rotate the credential where it was issued (for example GitHub, Expo, Google or Apple). Rewriting history doesn't un-leak it.
2. **Check for misuse.** Look at the provider's logs for activity since the leak.
3. **Clean the history.**
   - Not pushed yet: amend or reset the commit locally.
   - Already pushed: remove it with `git filter-repo` (for example `--replace-text`) on a fresh clone. The rewrite needs a force push, which the ruleset on `main` and `release` blocks for everyone, so only the repo owner does it, by changing the ruleset for the rewrite; nobody else runs `git push --force`.
   - Contact GitHub Support every time: commits referenced by pull requests or forks stay reachable until they remove them.
   - Every collaborator re-clones afterwards instead of pulling, so an old clone can't push the secret back.
4. **Prevent a repeat.** If gitleaks missed it, add a rule to `.gitleaks.toml` and check it without committing, for example with `echo '<fake value>' | gitleaks stdin --config .gitleaks.toml`.
