# Zeogloo

A privacy-first personal finance app that runs entirely on your phone, with a local voice assistant. No account, no cloud: your data never leaves the device.

<!-- SCREENSHOTS -->

<!-- DEMO GIF -->

## Features

- **Record expenses by voice.** Say something like "I spent twelve thousand pesos on Uber Eats" and the app fills in the expense for you.
- **An assistant that only drafts.** The on-device assistant prepares a draft; you check it in a confirmation card, adjust the name, amount, category or date, and nothing is saved until you confirm.
- **Manual entry.** Record an expense or an income by hand, and edit or delete it later.
- **Movements list.** Everything you've recorded, in one place, filtered by expenses or income.
- **Spanish and English.** Switch the language from the side menu.
- **Hide amounts.** Mask every amount on screen with one tap, for when someone is looking over your shoulder.

What's coming next is in [ROADMAP.md](ROADMAP.md).

## How it works

Everything happens on the phone:

```
microphone
   │  audio
   ▼
Parakeet (whisper.rn)           speech → text
   │  transcript
   ▼
Qwen (llama.rn)                 router: is it an expense? then: amount and name of a draft
   │  draft
   ▼
Confirmation card               you review, edit and confirm
   │  confirmed expense
   ▼
SQLite (Drizzle)                stored on the device
```

The speech and language models are downloaded once, on first launch. After that the app works fully offline: no network calls, no backend, no analytics.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) (LTS) and npm.
- A JDK and the Android SDK, set up as described in Expo's [Android development environment guide](https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=physical&mode=development-build&buildEnv=local).
- To commit changes: the [gitleaks](https://github.com/gitleaks/gitleaks) binary, which the pre-commit hook needs; see [docs/security.md](docs/security.md).
- A physical Android device with USB or wireless debugging turned on. [docs/testing_on_phone.md](docs/testing_on_phone.md) shows how to connect one with `adb`.

The app uses native modules (`whisper.rn`, `llama.rn`) that Expo Go doesn't include, so it runs as a [development build](https://docs.expo.dev/develop/development-builds/introduction/), not in Expo Go.

### Run it

```sh
git clone https://github.com/JJJGGGG/zeogloo.git
cd zeogloo
npm install
npm run android    # builds the development build, installs it on the connected phone and starts Metro
```

After the first build, `npm start` is enough to start the dev server; rebuild with `npm run android` when native dependencies change.

Optional settings (the database name, the dev flags) go in a `.env` file: copy `.env.example` to `.env` and read the comments there.

### First launch

On first launch the app downloads its two models from Hugging Face: a Parakeet model for speech recognition and a Qwen model for the assistant (the files are set in [src/config/app-config.ts](src/config/app-config.ts)). <!-- MODEL SIZES --> The setup screen shows the progress, and the app opens once both are loaded. Use Wi-Fi for this step.

### Supported devices

Android only for now.

<!-- MINIMUM DEVICE: RAM / storage -->

## Development

| Command | What it does |
|---|---|
| `npm start` | Start the Expo dev server. |
| `npm run android` | Build and install the development build on a connected Android device. |
| `npm test` | Run the Claude Code hook tests, then the Jest tests. |
| `npm run lint` | Run the linter, including the architecture rules. |
| `npm run eval:agent` | Run the agent evals against a local model server (see below). |
| `npm run eval:whisper` | Run the speech-recognition benchmark (see below). |
| `npm run eval:whisper:add` | Import benchmark clips recorded on the phone. |

### Agent evals

The agent evals run the assistant's real prompts against the same Qwen model on your computer and check the draft it stages. They need `llama-server` (from [llama.cpp](https://github.com/ggml-org/llama.cpp)) and the model file in `evals/models/`:

```sh
llama-server -m evals/models/<model>.gguf --jinja -c 4096 --port 8080   # in one terminal
npm run eval:agent                                                      # in another
```

Setup, options and how to read the output: [evals/README.md](evals/README.md). Results over time and when to rerun them: [docs/benchmarks/agent-benchmark.md](docs/benchmarks/agent-benchmark.md).

### Speech benchmark

The speech benchmark measures transcription accuracy on recorded phrases. The phrases are in the repo, but the recordings are not, so you need to record your own first: see [Record your own clips](docs/benchmarks/whisper-benchmark.md#record-your-own-clips) in [docs/benchmarks/whisper-benchmark.md](docs/benchmarks/whisper-benchmark.md).

### Build variants

Dev-only behavior (benchmark recording, agent logs) is in the `dev` build variant, the default in development. Switch each feature on in `.env` (see `.env.example`). See [docs/build-variants.md](docs/build-variants.md).

## Architecture

The code is organized feature-first ("screaming architecture"): each domain lives in its own folder with everything it needs, so a change usually stays inside one folder.

```
src/
├── app/              screens and routes (expo-router); they compose features, with no logic
├── features/
│   ├── agent/        the voice assistant: speech, model, tools, confirmation card
│   └── movements/    recording and listing movements
├── domain/           shared kernel: money, dates, language (pure)
├── components/ui/    design system, domain-free
├── hooks/            app-wide providers, query keys, database migrations
├── db/               Drizzle client and schema
├── utils/            platform adapters (audio, files, Whisper, llama, settings)
├── config/           app configuration (models, database name)
├── i18n/             UI copy in Spanish and English
├── theme/            design tokens and themes
└── container.ts      composition root: builds every repository and service
__tests__/            screen-level flow tests
drizzle/              database migrations
evals/                agent evals and speech benchmark (run on the computer)
```

- **Layers inside a feature:** `components/ → hooks.ts → service.ts → repository.ts → db/`, with `model.ts` (types and pure functions) usable from all of them. Business rules live in the service; only the repository touches the database.
- **Between features:** dependencies go one way, and only through each feature's `index.ts`. Each table has one owner feature.
- **Enforced by lint:** [`eslint-plugin-boundaries`](https://github.com/javierbrea/eslint-plugin-boundaries) checks the folder dependencies, and file-level rules keep each layer to its job, so a wrong import fails `npm run lint`.
- **Data flow:** [TanStack Query](https://tanstack.com/query) is the only way the UI reads and writes data, on top of local SQLite through [Drizzle](https://orm.drizzle.team/). Queries never poll; every write invalidates the queries it changes.
- **Composition root:** `src/container.ts` wires repositories and services together, so services receive their dependencies and can be tested with fakes.

Details and the reasons behind each choice: [.claude/rules/architecture.md](.claude/rules/architecture.md).

## Quality and testing

- **Characterization tests before refactors.** Before a large refactor, the current behavior is pinned with tests first, so the refactor can be checked against them.
- **Repository tests against real SQLite.** Repository tests run the real queries and migrations on an in-memory SQLite database, not on mocks.
- **Screen-level flow tests** in `__tests__/` go through a screen's route entry, so they survive refactors underneath.
- **Agent evals as a regression baseline.** The agent evals run the same cases against the real model and record the results, so a prompt or model change is compared against the previous run instead of judged by feel. See [docs/benchmarks/agent-benchmark.md](docs/benchmarks/agent-benchmark.md).

## Built with Claude Code

This project is developed with [Claude Code](https://claude.com/claude-code). The repo holds the setup that keeps AI-assisted changes consistent:

- **[CLAUDE.md](CLAUDE.md)**: the project overview, commands, repository map and the checklist every change must pass.
- **[.claude/rules/](.claude/rules/)**: architecture, code style and UI rules. Some always load, others only when working on matching paths.
- **Recorded decisions:** project decisions are written down in `.claude/rules/` with the reason and side effects, in the format in [recording-decisions.md](.claude/rules/recording-decisions.md), so later sessions don't undo them.
- **[clean-code-reviewer](.claude/agents/clean-code-reviewer.md)**: a read-only review agent that checks the diff against the architecture and code-style rules before a change is finished.
- **[security-reviewer](.claude/agents/security-reviewer.md)**: a read-only review agent for changes that touch privacy, secrets or the guardrails.
- **Secret guards:** a hook keeps Claude's file tools away from env files, and gitleaks scans staged changes before a commit ([docs/security.md](docs/security.md)).
- **Lint after every edit:** a hook in [.claude/settings.json](.claude/settings.json) runs ESLint on each file Claude edits ([lint-file.mjs](.claude/hooks/lint-file.mjs)) and sends the errors back to be fixed right away.

## Contributing

- **Branches:** every change goes on a new branch and reaches `main` through a pull request. Direct pushes to `main` are disabled.
- **`release`:** holds stable code only.
- **Before opening a pull request:** `npm run lint` and `npm test` must pass.

## Models and credits

Zeogloo downloads these models on first launch. The exact files are set in [src/config/app-config.ts](src/config/app-config.ts); the licenses below are the ones stated on each model card.

| Model | File | Source | License |
|---|---|---|---|
| [Parakeet Ultra](https://huggingface.co/moondream/parakeet-ultra) by Moondream, from NVIDIA's Parakeet TDT 0.6B v3, converted to ggml and quantized (community conversion) | `ggml-parakeet-ultra-0.6b-q8_0.bin` | [adebimpe1/parakeet-ultra-ggml](https://huggingface.co/adebimpe1/parakeet-ultra-ggml) | [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/) |
| Qwen3.5 2B, GGUF (quantized by Unsloth) | `Qwen3.5-2B-Q4_K_M.gguf` | [unsloth/Qwen3.5-2B-GGUF](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) | Apache 2.0 |

On the phone, the models run through [whisper.rn](https://github.com/mybigday/whisper.rn) and [llama.rn](https://github.com/mybigday/llama.rn), the React Native bindings for [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and [llama.cpp](https://github.com/ggml-org/llama.cpp).

## License

Zeogloo's code is released under the [MIT](LICENSE) license. The models above keep their own licenses.
