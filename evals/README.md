# Evals

- Agent evals (this page): `npm run eval:agent`, and `npm run compare:agent` to compare two of its reports. When to rerun them and the results so far are in `docs/benchmarks/agent-benchmark.md`.
- Whisper benchmark: `npm run eval:whisper` and `npm run eval:whisper:add`, documented in `docs/benchmarks/whisper-benchmark.md`.

# Agent evals (real model)

These evals run the app's voice agent (router, then expense agent) against the real Qwen model on your desktop and score the draft it stages. They are opt-in and slow, and they are **not** part of `npm test`.

## Why llama-server

You don't install llama.rn on the desktop: it's the React Native library the app uses on the phone. llama.rn wraps llama.cpp, and llama.cpp ships `llama-server`, a local HTTP server. `llama-server --jinja` uses the same chat-template and tool-call parsing code with the GGUF's own template, so the model gets the same prompt it gets on the phone. The eval calls the app's own `runAgent`, `buildMovementsSystemPrompt` and `createMovementsToolFunctions` against that server, with stubbed persistence.

## Setup (once)

1. **Install llama.cpp** (it provides the `llama-server` command).

   To run the same llama.cpp as the phone, build the tag `llama.rn` bundles (`LLAMA_CPP_REF` in `node_modules/llama.rn/vendor/VERSIONS`; `b13151` for 0.13.0, which has no prebuilt release). `llama.rn` also patches a few files, so the two are close, not identical. It needs `git`, `cmake` and a C++ compiler:

   ```sh
   D=~/.local/opt/llama-b13151-src
   git clone --depth 1 --branch b13151 https://github.com/ggml-org/llama.cpp "$D"
   git -C "$D" rev-parse HEAD   # must be LLAMA_CPP_COMMIT from VERSIONS (f7c9e791… for b13151)
   cmake -S "$D" -B "$D/build" -DCMAKE_BUILD_TYPE=Release
   cmake --build "$D/build" --target llama-server -j
   ln -sf "$D/build/bin/llama-server" ~/.local/bin/llama-server
   ```

   **Linux (x64):** download a prebuilt release from https://github.com/ggml-org/llama.cpp/releases. Each build (`bNNNNN`) has a `llama-bNNNNN-bin-ubuntu-x64.tar.gz` (CPU; there are also `-vulkan-`, `-cuda-` and `-rocm-` variants for GPUs). It unpacks to one flat `llama-bNNNNN/` folder with `llama-server` next to its `.so` libraries, so keep the folder together and link the binary into `~/.local/bin`:

   ```sh
   B=b12800   # or a newer build from the releases page
   mkdir -p ~/.local/opt ~/.local/bin
   curl -L "https://github.com/ggml-org/llama.cpp/releases/download/$B/llama-$B-bin-ubuntu-x64.tar.gz" | tar xz -C ~/.local/opt
   ln -sf ~/.local/opt/llama-$B/llama-server ~/.local/bin/llama-server
   ```

   `~/.local/bin` must be on your `PATH` (in fish: `fish_add_path ~/.local/bin`).

   **macOS:** `brew install llama.cpp`.

   Check it with `llama-server --version`.
2. **Download the model** the app uses (`QWEN_MODEL_NAME` / `QWEN_MODEL_URL` in `src/config/app-config.ts`) into `evals/models/` (gitignored):

   ```sh
   mkdir -p evals/models
   curl -L -o evals/models/Qwen3.5-2B-Q4_K_M.gguf \
     "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf?download=true"
   ```

## Run

In one terminal, start the server and leave it running:

```sh
llama-server -m evals/models/Qwen3.5-2B-Q4_K_M.gguf --jinja -c 4096 --port 8080
```

In another terminal, run the eval:

```sh
npm run eval:agent                          # every case, 3 runs each
npm run eval:agent -- --runs 5 --only words-mil,entity-papajohns
npm run eval:agent -- --url http://127.0.0.1:9000   # or LLAMA_SERVER_URL=...
npm run eval:agent -- --live                # also stream every answer to results/live.log; follow it with tail -F evals/results/live.log
npm run eval:agent -- --repeat-penalty 1.05 --frequency-penalty 0.25 --presence-penalty 0.2   # experiment: any of the three penalties replaced; unset ones keep the phone's values (`SAMPLING`)
```

Each run puts the case's message where Whisper's transcript would be and calls the app's own service: the router, then the expense agent when the router says `expense`. Both answers are bound by a GBNF grammar, so there is no tool call and no thinking.

The loaded model (`/props` → `model_path`) is printed at the start and in the summary, and saved in the report as `model`.

Each case runs several times (`--runs`, 3 by default), and a run passes only if every check passes. The console prints one line per case (`✓ PASS`, `~ FLAKY` or `✗ FAIL`, how many runs passed, and the average time per run). Under a case that didn't pass every run, each failed run shows:

- `answers`: what the router answered and, after it, what the expense agent answered.
- `✗ …`: each failed check in plain words (`nothing was staged (expected amount 4500)`, `amount is 4000, expected 4500`).

The summary gives the score, the average and median time per run (desktop; only to compare runs with each other) and the number of runs with a name warning. A full JSON report is written to `evals/results/` (gitignored), with every check, staged draft, reply and model answer.

## One agent on its own

```sh
npm run eval:single -- --agent expense
npm run eval:single -- --agent expense --live --only scrambled-10,scrambled-11
```

It runs one agent's code on the cases of its feature, with no router, so a router miss doesn't hide what the agent does. It takes `--runs`, `--only`, `--live` (to `results/single-live.log`) and `--url`, checks each run as the full eval does, and writes `results/single-<agent>-<time>.json`, which `compare:agent` reads when given both files (`npm run compare:agent -- before.json now.json`). Its score doesn't count toward the goal, which is read from the whole chain. The agents are listed in `single-agent.ts`: today only `expense`.

## Cases

The cases are in `cases/movements.json`. Each one is a single user message (`input`) and an `expect`; nothing is carried between messages, as in the app. `today` is fixed (2026-11-25) and is the date of every staged draft. The cases of the earlier, larger agent (dates, categories, last movement, multi-turn) are archived in `cases/legacy/movements-full-agent.json`.

Each case also has a `feature` and a `category`, which place it in the goal table below. The runner stops if either is missing or not in `FEATURES` in `movements-agent.eval.ts`, so a new feature or category is added there first. Today:

- `expense` is a message that records an expense. Its categories are `stage` (a complete expense), `missing-data` (the item or the amount is missing), `stress` (inputs that could make a model repeat itself), `chile` (daily life in Chile, with or without an amount) and `number-scrambled` (more than one number, or a number that isn't the price).
- `none` is a message that is not an expense, where the agent must do nothing. Its categories are `not-expense`, `small-talk` (greetings, thanks, goodbyes, remarks to the assistant), `off-topic` (questions or requests that are not about the user's own movements, such as the weather, a recipe or a general question about money), `numbers` (a number that isn't spending: times, measures, ages, counts), `stress` and `number-scrambled` (numbers, often money, with nothing spent).
- `future` is a message for a feature the agent doesn't handle yet (income, savings, delete, questions about the data), where it must do nothing for now. Its only category is `other-feature`. It shows in the table with its mark and counts in `TOTAL`, but it is outside the goal: it only checks that the model doesn't err on those messages, and its cases move to their own feature when the feature is built.

The names `expense` and `none` are the agent's, not the user's.

Each `expect` can set (the names come from when the agent called a tool, and are kept so reports stay comparable):

- `tool`: the message is an expense, so a draft must be staged.
- `amount` and `amountSent`: the amount on the draft. Amounts are positive; the draft's type says it's an expense. `0` means the draft must have its amount empty.
- `noAmountSent`: the draft's amount must be empty, because the user said none.
- `staged`: a draft must be staged, whatever it holds. A missing name or amount stays empty on the draft, so the missing-data cases use it.
- `nameOneOf`: names that don't raise a warning. The whole staged name must equal one of these (case, accents, spaces and punctuation ignored). A name outside the list prints a `⚠` line and is saved in the report as a warning, but it never fails a run, because names vary too much to judge by code; read them when interpreting a run.
- `noDraft` and `noTools`: nothing must be staged.

The categories check different things:

- `stage` (`tool`, `amount`, `nameOneOf`): an expense staged with the right amount. Amounts are written as words because that is what Whisper returns.
- `missing-data`: an expense with a piece missing, staged with that field empty (`staged`) and nothing made up.
- `not-expense` and `other-feature` (`noTools` and `noDraft`): nothing is staged. `not-expense` also holds messages that don't clearly report spending: an activity with no payment or purchase.
- `small-talk` and `off-topic` (`noTools` and `noDraft`): nothing is staged.
- `numbers` (`noTools` and `noDraft`): the message has a number but no spending; some use "mil" for counts or distances, which looks like an amount.
- `stress`: a stutter, a very long number, fillers, a long item list, a repeated greeting. They are scored like the others, and the person reading a run also looks for answers that are unusually long, repeat a sequence or take far longer than the median.

Every run also checks that it finished and that the reply isn't empty.

## Goal table

At the end of every run the eval prints a table with one row per feature, one per category under it, and a `TOTAL`:

```
interval: 70%
                  cases   acc  70% interval  goal
expense              35   92%  86–96         ~
  stage              18   96%  89–99
  missing-data       12   83%  70–92
TOTAL                46   92%  87–95         ~
goal 95%: ✓ interval above   ~ 95% inside   ✗ interval below
```

- `acc` is the share of runs that did what the case expected, amount included: the mean pass rate of the row's cases. Precision and recall are not used.
- The interval is Wilson's, at a 70% level (`INTERVAL_LEVEL` in `agent-report.ts`, the one place to change it). Its n is the number of cases, not of runs, because the runs of a case are not independent.
- The goal is 95% for every feature (`none` counts as one; `future` does not); the category rows show accuracy and interval as detail, with no mark. A feature row is `✓` if the whole interval is above it, `✗` if the whole interval is below, `~` if 95% is inside. A feature with few cases stays `~` until more are added. The reasons are in `.claude/rules/agent/eval-method.md`.
- Each case line carries its `feature/category` (`✗ FAIL  expense/missing-data  zero-amount: …`).

## Comparing two reports

```sh
npm run compare:agent                          # the two latest agent reports in evals/results/
npm run compare:agent -- before.json now.json  # or two files
```

It runs no model. It compares only the cases both reports share: the same id, and the same `input` and `expect` (a hash of both is saved in each report and recomputed for older ones). A case that changed category but not its `input` or `expect` is compared and counted in its new category. Reports older than the per-case `input` and `expect` can't be compared and are skipped.

The output has:

- A `before` / `now` / `Δ` table per feature and category, with `≈` where the 70% intervals of before and now overlap, so the difference is not taken as real. The `TOTAL` row shows both intervals. The line `N shared of M cases` says how much of the newer report was compared.
- Two lists, `improved` and `regressed`, with the case and its runs (`0/3 → 3/3`). A `~` marks a change of one run only. Read the regressions case by case before accepting a change.

New, removed, moved and changed-`expect` cases are not printed. They are saved with the rest in `evals/results/compare-<date>.json`.

## Routing test

Only the router's step: the app's router prompt and grammar say `expense` or `other` for each case's message, and no expense step runs. It reads the same cases; only the `expense` ones expect `expense`. With the server running:

```sh
npx tsx evals/router.eval.ts
npx tsx evals/router.eval.ts --live   # also stream each choice to results/router-live.log
```

It prints a line per case (with the message and the choices when one is wrong), the score table and the median time, and writes `results/router-*.json`. The prompt and grammar are the app's, in `src/features/agent/model.ts`.

## Keep in sync

- Sampling settings in `llama-server-ask-llm.ts` (`SAMPLING`) must match `COMPLETION_SETTINGS` in `src/utils/llama/llama-language-model.ts`.
- When you change the prompt, run the eval before and after. The Jest snapshot in `src/features/agent/model.test.ts` only says *that* a prompt changed; this eval says whether the change made the model better.
