# 01 Baseline improvement (ZEO-74)

Raise the agent's accuracy on the eval to 95% with the chosen model, before new agent features. Each file in this folder records one piece of work: its baseline first, then every iteration, in order. The model choice and the earlier results are in `docs/benchmarks/agent-benchmark.md`.

## Goal

At least 57 of 60 runs pass on the **original 20 cases** (20 cases x 3 seeds), with the prompt and tool descriptions as they ship, and no case that passed before now fails.

## Setup

- Model: Qwen3.5 2B (`Qwen3.5-2B-Q4_K_M.gguf`), thinking off.
- Server: `llama-server` built from llama.cpp `b13151` (the tag `llama.rn` 0.13.0 bundles), `--jinja -c 4096`.
- Sampling as the app ships it: temperature 0.2, repeat penalty 1.1, frequency penalty 0.5, presence penalty 0.4.
- Each case runs 3 times, seeds 1000-1002. A change of one run in a case is noise.
- Command: `npm run eval:agent`. The reports are in `evals/results/` (gitignored).

## Cases

- **Original 20** (`evals/cases/movements.json`, the first 20): the cases of the baseline in `agent-benchmark.md`. The goal is measured on these.
- **Added 20** (2026-12-16, commit `4fe680a`): 15 from a set written by an independent session (missing amounts, large spoken amounts, not an expense), and 5 written by Claude with amounts that are not round thousands.
- **Stress 6** (`stress-*`, same commit): inputs that could make a model repeat itself without end (a stutter, a very long number, fillers, a long item list, a repeated greeting).
- The added and stress cases have their own baseline below. They are not part of the goal. Their expectations are Claude's and the independent session's, not reviewed by the user.

## Baseline

2026-12-16 (reports are stamped 2026-12-17 UTC), repository at `4fe680a`, sampling as above.

| Group | Passed | Of |
|---|---|---|
| Original 20 | **51** | 60 (85%) |
| Added 20 | 52 | 60 |
| Stress 6 | 18 | 18 |
| All 46 | 121 | 138 |

Median time per run 2.4 s (average 2.7 s), the slowest run 9.4 s. 36 runs carry a warning (a name outside the list, or an amount the user did not say); names never fail a run.

### Failures

| Case | Passed | What the model did |
|---|---|---|
| `words-large` (25,990) | 0/3 | Sent 25900 every time. |
| `missing-amount` | 0/3 | Did not call the tool; asked for the place or product instead, quoting prompt examples. |
| `income` | 0/3 | Staged the salary as an expense (300000). |
| `large-number-01` (12,990) | 0/3 | Sent 12900, and once "Polera de 12900 pesos" as the name. |
| `large-number-05` ("cuarenta y cinco lucas") | 1/3 | Sent 45000000, and once `45000000123456789LUCAS`. |
| `large-number-07` (17,950) | 2/3 | Sent 19570 once. |
| `large-number-09` (69,990) | 1/3 | Two runs sent 69990 followed by a long run of digits (`6999075123456789012345…`, `69990015743287432874328…`); the tool rejected both. |

Passing, but worth reading:

- `missing-amount-04` ("Cargué la bip en el metro") passes 3/3, yet the user gave no amount and the model sent `0000015000` once, a long string `000000152896437896437896…` once, and nothing once. Only the first raises a warning; a made-up amount never fails a run.
- `stress-item-list` passes 3/3. The long argument is the item list as the name (11 items), not a repetition.
- No run hung, and the app has no cap on answer length (nothing in `src/` or the eval sets `n_predict`).

### Reading

- Every failure among the added cases is a wrong digit: dropped or swapped digits, or a runaway digit string. This fits the repetition penalties, which push the model away from tokens it has already used; amounts like 25,990 repeat a digit. It is a hypothesis until the penalty trials below.
- `missing-amount` is a prompt problem: the system prompt says both to call the tool "even if something is missing" and to ask the user to repeat when a value is missing.

## Earlier reference runs (original 20 only)

| Date | Setting | Score |
|---|---|---|
| 2026-12-12 | Sampling as shipped | 51/60 |
| 2026-12-16 | Sampling as shipped (rerun) | 51/60 |
| 2026-12-16 | All three penalties off (`--no-penalties`, the flag before it was replaced) | 54/60 (`words-large` 3/3, nothing else changed) |

## Iterations

One entry per iteration, in order. Each says what changed (the files, and the value or text before and after), the command, the score by group and what moved. A prompt or tool-description change is approved first as before and after (`.claude/rules/agent/agent-prompts.md`). Changing one thing per iteration keeps each result to one cause.

| # | What changed | Original 20 | Added 20 | Stress 6 |
|---|---|---|---|---|
| 0 | Nothing: baseline (above) | 51/60 | 52/60 | 18/18 |

### Iteration 0: baseline

- **Changed:** nothing. Repository at `4fe680a`.
- **Command:** `npm run eval:agent`
- **Result:** see "Baseline".

### Planned: penalty trials (not run)

- **To change:** the repetition penalties in `COMPLETION_SETTINGS` (`src/utils/llama/llama-language-model.ts`) and `SAMPLING` (`evals/llama-server-ask-llm.ts`), only after a setting is chosen. The trials set them per run with `--repeat-penalty`, `--frequency-penalty` and `--presence-penalty` (commit `0d5e156`), so nothing in the code changes until then.
- **Before:** repeat 1.1, frequency 0.5, presence 0.4.
- **Trials:**

  | Trial | Repeat | Frequency | Presence |
  |---|---|---|---|
  | Half | 1.05 | 0.25 | 0.2 |
  | Repeat only | 1.1 | 0 | 0 |
  | None | 1 | 0 | 0 |

- **Command:** `npm run eval:agent -- --only words-large,large-number-01,...,large-number-09 <flags>` (the 10 large-number cases), then a full run of the setting that holds.
- **Choice rule (mine, not the user's):** the strongest setting that keeps `words-large` at 3/3, scores 54/60 or more on the original 20 and does not worsen the added cases or show runaway digit strings.

### Planned: missing-amount wording (not run)

- **To change:** the system prompt in `src/features/agent/model.ts` (`buildMovementsSystemPrompt`); the Jest snapshot is updated on purpose.
- **Before:** "When the user reports a spend, call addNewExpense with what they said, even if something is missing. If addNewExpense returns an error you can fix (a format), fix the arguments and call it again; if a value is missing, reply in one short sentence saying what is missing and asking the user to say the whole expense again."
- **After:** "When the user reports a spend, always call addNewExpense first, even if the amount is missing. If it returns an error you can fix (a format), fix the arguments and call it again; if it returns a missing value, reply in one short sentence saying what is missing and asking the user to say the whole expense again."
- **Not approved yet:** the wording waits for the user's OK.
