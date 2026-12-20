# 01 Baseline improvement (ZEO-74)

Raise the agent's accuracy on the eval to 95% with the chosen model, before new agent features. Each file in this folder records one piece of work: its baseline first, then every iteration, in order. The model choice and the earlier results are in `docs/benchmarks/agent-benchmark.md`.

## Goal

95% accuracy for each feature of the eval (`none`, the cases where the agent must not act, counts as a feature), read through a confidence interval at 70% (the table `eval:agent` prints, which still lists each category as detail), with the prompt and tool descriptions as they ship. The method is in `.claude/rules/agent/eval-method.md`. This replaces the earlier goal of 57 of 60 runs on the original 20 cases, which the iterations below were measured against; the user set the new one on 2026-12-19 and narrowed it from each feature and category to each feature the same day.

## Setup

- Model: Qwen3.5 2B (`Qwen3.5-2B-Q4_K_M.gguf`), thinking off.
- Server: `llama-server` built from llama.cpp `b13151` (the tag `llama.rn` 0.13.0 bundles), `--jinja -c 4096`.
- Sampling as the app shipped it at the baseline: temperature 0.2, repeat penalty 1.1, frequency penalty 0.5, presence penalty 0.4.
- Each case runs 3 times, seeds 1000-1002. A change of one run in a case is noise.
- Command: `npm run eval:agent`. The reports are in `evals/results/` (gitignored).

## Cases

- **Original 20** (`evals/cases/movements.json`, the first 20): the cases of the baseline in `agent-benchmark.md`. The earlier goal (57 of 60 runs) was measured on these; the current goal covers every case, by feature (the table also lists categories as detail).
- **Added 20** (2026-12-16, commit `4fe680a`): 15 from a set written by an independent session (missing amounts, large spoken amounts, not an expense), and 5 written by Claude with amounts that are not round thousands.
- **Stress 6** (`stress-*`, same commit): inputs that could make a model repeat itself without end (a stutter, a very long number, fillers, a long item list, a repeated greeting).
- The added and stress cases have their own baseline below. They were outside the earlier goal; the current one includes them. Their expectations are Claude's and the independent session's, not reviewed by the user.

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
| 1 | Penalties 1.05 / 0.25 / 0.2 (run by flags, then set in the code) | 54/60 | 58/60 | 18/18 |
| 2 | missing-amount wording in the system prompt | 51/60 | 58/60 | 18/18 |

### Iteration 0: baseline

- **Changed:** nothing. Repository at `4fe680a`.
- **Command:** `npm run eval:agent`
- **Result:** see "Baseline".

### Iteration 1: Half penalties (full run)

- **Changed:** the three penalties, set by flags for this run: repeat 1.05, frequency 0.25, presence 0.2 (before: 1.1, 0.5, 0.4). After the run they were made the shipped values in `COMPLETION_SETTINGS` (`src/utils/llama/llama-language-model.ts`) and `SAMPLING` (`evals/llama-server-ask-llm.ts`), as the user asked, so the flags are no longer needed for this setting.
- **Command:** `npm run eval:agent -- --repeat-penalty 1.05 --frequency-penalty 0.25 --presence-penalty 0.2`
- **Result (report `movements-2026-12-17T01-42-47-920Z.json`):** all 46 cases 130/138 (94%); original 20 54/60; added 20 58/60; stress 6 18/18. Median 2.3 s, no run above 2.5 times the median. The only argument over 80 characters is the 11-item name in `stress-item-list`.
- **What moved:** `words-large` 0/3 to 3/3; `large-number-01` and `-09` now 3/3, with no runaway digit strings. The added cases went from 52 to 58.
- **Still failing:** `missing-amount` 0/3 (asks for the place instead of calling the tool), `income` 0/3 (staged as an expense, 300000), `large-number-05` 2/3 (4500 for 45,000), `large-number-07` 2/3 (19570 for 17,950).
- **Against the goal:** 54/60 of the 57 needed. `missing-amount` is the 3 runs the prompt wording below targets; `income` stays failing (income by voice is not in this card).

### Penalty trials before iteration 1 (run 2026-12-16, 17 cases)

- **Changed:** nothing in the code at the time. The penalties were set per run with `--repeat-penalty`, `--frequency-penalty` and `--presence-penalty` (commit `0d5e156`), while `COMPLETION_SETTINGS` and `SAMPLING` held repeat 1.1, frequency 0.5, presence 0.4.
- **Cases (17):** the 10 large-number cases (`words-large`, `large-number-01` to `-09`), `missing-amount-04` and the 6 `stress-*` cases. Only `words-large` is one of the original 20.
- **Command:** `npm run eval:agent -- --only <the 17 ids> <flags>`

| Trial | Repeat | Frequency | Presence | Passed (of 51) | Median |
|---|---|---|---|---|---|
| Half | 1.05 | 0.25 | 0.2 | **49** | 2.17 s |
| Repeat only | 1.1 | 0 | 0 | 44 | 2.31 s |
| None | 1 | 0 | 0 | 47 | 2.40 s |

- `words-large`: 3/3 in all three trials.
- No runaway digit strings in any trial, including `large-number-09`, which had two in the baseline. The only argument over 80 characters is the real 11-item name in `stress-item-list`. No run far above the median (slowest 3.9 s). Stress cases 3/3 everywhere, no loops.
- `large-number-01` (12,990 sent as 12900): Half 3/3, Repeat only 0/3, None 3/3.
- `large-number-05` (45,000 sent as 4500): Half 2/3, Repeat only 0/3, None 0/3.
- `large-number-07` (17,950 sent as 19570): 2/3 in all three. It fails under every setting, as does `large-number-05` in two of three, so these two are not caused by the penalties.
- With 3 runs per case, a difference of one run is noise; the Half against None gap is small, and only Repeat only is clearly worse.
- **Reading (mine):** Half is the strongest setting that keeps `words-large` at 3/3 and shows no runaways. Whether it reached 54/60 on the original 20 could not be told from these trials (they hold one original case); the full run in iteration 1 answered it: 54/60.
- **Choice rule (mine, not the user's):** the strongest setting that keeps `words-large` at 3/3, scores 54/60 or more on the original 20 and does not worsen the added cases or show runaway digit strings.
- **Next:** a full run with Half, which is iteration 1 above.

### Iteration 2: missing-amount wording

- **Changed:** the system prompt in `src/features/agent/model.ts` (`buildMovementsSystemPrompt`), approved by the user as before and after; the Jest snapshot is updated on purpose, and one assertion in `model.test.ts` follows the new text. Penalties stay at 1.05 / 0.25 / 0.2.
- **Before:** "When the user reports a spend, call addNewExpense with what they said, even if something is missing. If addNewExpense returns an error you can fix (a format), fix the arguments and call it again; if a value is missing, reply in one short sentence saying what is missing and asking the user to say the whole expense again."
- **After:** "When the user reports a spend, always call addNewExpense first, even if the amount is missing. If it returns an error you can fix (a format), fix the arguments and call it again; if it returns a missing value, reply in one short sentence saying what is missing and asking the user to say the whole expense again."
- **Aim:** `missing-amount` (0/3), where the model asked for the place or product instead of calling the tool.
- **Command:** `npm run eval:agent`
- **Result (report `movements-2026-12-17T01-51-56-476Z.json`, commit `9b82f86`):** all 46 cases 127/138 (92%); original 20 **51/60** (iteration 1: 54); added 20 58/60; stress 6 18/18. Median 2.2 s, no slow runs, no runaway digits.
- **What moved:**
  - `missing-amount` stays 0/3: the model still asks "cuál fue el nombre del lugar o producto" instead of calling the tool.
  - `zero-amount` ("Gasté cero pesos en pan") went from 3/3 to **0/3**: the model now answers "No hay ningún gasto que registrar" without calling the tool. This is a regression caused by the new wording.
  - `large-number-05` 2/3 to 1/3 and `large-number-07` 2/3 to 3/3: one-run changes, noise.
- **Reading (mine):** the wording did not change what the model does for `missing-amount`, and it made the model skip the tool for `zero-amount`. The goal (57/60) is further away than after iteration 1. The iteration fails the rule that no case that passed before may now fail.
