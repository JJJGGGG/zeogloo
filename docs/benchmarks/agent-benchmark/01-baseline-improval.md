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

## New set (2026-12-19)

The goal changed to one row per feature, and the set grew so each goal feature has 53 cases (one failure allowed at the 70% level): `expense` 53, `none` 53 (later 57), `future` 4, outside the goal. Cases are scored per feature with the Wilson interval at 70% (`eval:agent` prints the table). The new and moved cases have no earlier report, so this set has its own baseline; `compare:agent` compares only the cases two reports share. Every row below is accuracy over cases, then the 70% interval.

| # | What changed | Cases | `expense` | `none` | Report |
|---|---|---|---|---|---|
| 3 | Baseline of the new set (prompt as in iteration 2) | 110 | 92% (87.0–94.9) ~ | 89% (83.4–92.4) ✗ | `movements-2026-12-20T00-56-30-139Z.json` |
| 4 | Prompt and tool changes, drafts with empty fields, grading of the last call (all at once, at the user's request) | 110 | 89% (83.4–92.4) | 98% (95.0–99.3) ✓ | `movements-2026-12-20T02-23-01-144Z.json` |
| 5 | Lucas unsupported, four cases moved to `none`, eight long-number cases added | 114 | 84% (78.4–88.8) ✗ | 98% (95.4–99.3) ✓ | `movements-2026-12-20T02-40-23-020Z.json` |

### Iteration 3: baseline of the new set

- **Changed:** nothing in the agent. The cases grew from 46 to 110: `none` got 14 `numbers`, 26 `small-talk` and `off-topic`, and 6 stress cases; `expense` got 18; `question`, `delete-last`, `income` and `savings` moved to the feature `future`.
- **Result:** `none/numbers` 64%, `missing-data` 88%. Failing: `missing-amount`, `missing-everything` and `income` (0/3), `large-number-05` and `-07`, `numbers-10` to `-14`, `stress-none-02`, `stage-new-02` and `-04`.

### Iteration 4: prompt rewrite, all at once

- **Changed (several, at the user's request, to save runs):**
  - System prompt cut to behavior shared by all tools; the call-anyway rule moved to the tool description; the follow-up after an error moved into the error the tool returns.
  - The tool is called when the user wants to record an expense or says something cost or took money; examples in words, each with the reasoning for calling or not; a no-call example.
  - The agent stages a draft even when the name or amount is missing; the card opens those fields. Only an unusable value returns an error ("Fix it and do it again.").
  - The eval grades the last tool call, and a call after the staged draft fails the run; the missing-data labels expect a staged draft.
- **Result:** `none/numbers` 64% to 93%, `stress-none-02` fixed, `income` fixed. 89 cases shared with iteration 3 went from 90% to 97%.
- **Not fixed:** `numbers-10` (a phone number staged as an expense), the digit errors in long amounts (`large-number-07`), and cases the model rightly did not draft (see below).

### Iteration 5: lucas unsupported, label fixes, long numbers

- **Changed:**
  - The luca and palo sentence is removed from the `amount` description, and the decision is in `project-decisions.md`; the four cases that used lucas are removed.
  - Four cases the model rightly did not draft (the feria, the haircut, zero pesos, "Quiero anotar un gasto") moved to `none/not-expense`.
  - Eight `expense/stage` cases with amounts from 184,500 to 2,500,000 were added.
- **Result (report `movements-2026-12-20T02-40-23-020Z.json`, 114 cases):** `expense` 84%, `none` 98%, `future` 100%.
- **Against iteration 4 on the 102 shared cases:** `expense/missing-data` 100% to 81%, `expense/stage` 95% to 88%; `none` unchanged.
- **Regressed:** `words-large` and `large-number-09` (3/3 to 0/3), `missing-amount-04` (3/3 to 0/3), `missing-new-01` and `-03` (3/3 to 1/3).
- **Failing:**
  - Wrong digits in long amounts: 25900 for 25,990; 6990 for 69,990; 64990 for 649,990; 89000 for 800,000; 32000 for 312,000; 19500 for 17,950. Six `expense/stage` cases.
  - The model replied that it was not an expense for "Cargué la bip en el metro", "Pagué la luz" and "Pagué el taxi de vuelta a la casa", which are expenses with no amount.
  - `numbers-10`: a phone number staged as an expense named "Bencina" with no amount.
- **Reading (mine):** the amount description lost the luca sentence between iterations 4 and 5, which is the only change to the prompt, and `words-large` and `large-number-09` fell from 3/3 to 0/3 in the same run. One report cannot show whether the sentence helped; the intervals overlap. The digit errors match the baseline's, where `words-large` and `large-number-09` also failed before the penalties were halved.

### Iteration 6: call condition without "cost", complex-number examples

- **Changed:** in the tool description, the call condition became "wants to record an expense, says they paid, bought or spent something, or says what it cost them, with what they said, even if the price is missing" (before: "…or says something cost or took money…"). The luca example gave way to two number-word examples (105,300 and 3,040,000). Commit `244bb13`.
- **Command:** `npm run eval:agent -- --only` on eight cases, default penalties. Report `movements-2026-12-20T02-58-10-452Z.json` (8 cases, not comparable with the full set).
- **Result:** the three missing-data cases that had fallen (`missing-amount-04`, `missing-new-01`, `missing-new-03`) went back to 3/3, and so did `large-number-09`, `stage-new-13` and `stage-new-17`. `words-large` and `stage-new-12` still failed (25900 for 25,990; 699990 for 649,990).
- **Reading (mine):** the model reads "says something cost" as "mentions a price", so the wording, not the luca sentence, probably caused the missing-data refusals.

### Iteration 7: more number examples, the conversion rule, and penalty trials

- **Changed (two things at once, which I flagged as a risk):** examples 2 and 3 became 475,000 (round thousands) and 149,990 (a 990 ending); the `amount` description gained "write number words as digits, keeping every part". Commits `52d5ae9`, `0b19589`.
- **Result (six digit cases, default penalties, `…T03-10-15-240Z.json`):** 44%, worse than iteration 6. `stage-new-13` and `stage-new-17` went from 3/3 to 0/3 (890000 for 800,000; 321000 for 312,000).
- **Penalty trials on the same prompt (six cases, `…T03-14-05` to `…T03-17-37`):** repeat/frequency/presence 1/0/0, 1.05/0/0, 1/0.25/0, 1/0/0.2 and 1.05/0.1/0.1 all scored the same 44%, case by case. The original 1.1/0.5/0.4 scored 28%. Penalties made no difference to the digit errors with this prompt.
- **For reference:** iteration 6's prompt with all penalties off (`…T03-01-11-015Z.json`) passed 4 of the 6 cases (67%).
- **Looping:** the six-case runs have no stress cases, so they don't test it; the longest model answer was 29 characters. A full run with penalties off is still needed before the penalties are removed.

### Iteration 8: the tool reads number words (Microsoft Recognizers)

- **Changed:** `normalizeModelAmount` tries digits first and then number words in the app's language, with `@microsoft/recognizers-text-number` (`amount-words.ts`): one number must cover the whole text, so "tres lucas" and decimals stay errors. The `amount` description became "Positive pesos in words, exactly as the user said them", and the examples pass the amount in words. Commits `1d3ca9f`, `5a33c60` (the package's `browser` build exports nothing under Metro, so the file is imported by path), `4ca11ee`.
- **Full run `…T03-34-29-010Z.json` (114 cases, default penalties), before the library was committed (prompt of `0b19589`):** `expense` 90% [84.8-93.5] ✗, `none` 98% [95.4-99.3] ✓, `future` 75% (the `savings` case staged a draft). Against iteration 5: `words-large`, `large-number-09`, `missing-amount-04` and `stage-new-12` improved; `stage-new-09` and `savings` regressed.
- **Failing in that run:** `large-number-07` (19500 for 17,950), `stage-new-09` (15900 for 15,990), `stage-new-12`, `stage-new-13`, `stage-new-17` (wrong digits); `missing-new-01` and `-03` (an amount of "000000" and "100000" sent when the user said none); `numbers-10` (phone number) and `savings` (called the tool).
- **Full run of the final state (`…T04-28-43-549Z.json`, 114 cases, default penalties; matched to `4ca11ee` by its time):** `expense` 94% [90.1-96.8] ~, `none` 98% [94.5-99.0] ~, `future` 75% (outside the goal). Neither goal row is proven.
- **Against the run above on the 114 cases:** `expense/stage` 87% to 100%, `expense/missing-data` 92% to 81%, `expense/stress` 100% to 92%.
- **Improved:** `large-number-07`, `stage-new-09`, `-12`, `-13`, `-17`, `missing-new-03` and `savings`.
- **Regressed:** `missing-amount-04` and `income` (3/3 to 0/3), `missing-new-01` (2/3 to 0/3), `stress-fillers` (3/3 to 1/3), `missing-new-04` and `not-expense-08` (3/3 to 2/3).
- **Failing:**
  - `missing-amount-04` ("Cargué la bip en el metro"): no call; the model answers that there is no expense with a price.
  - `missing-new-01` ("Pagué la luz"): the model invents a long amount in words that can't be read; one run repeated it until the step limit.
  - `stress-fillers`: sends "dos mil en el metro" as the amount, and after the error asks the user instead of calling again.
  - `missing-new-04` ("Gasté siete mil"): one run sent the amount as the name and no amount.
  - `not-expense-08` (zero pesos): one run drafted it.
  - `numbers-10` (a phone number): drafted as "Bencina", the item in one of the examples.
  - `income`: drafted as an expense.
- **On the phone (user):** the conversion time is fine. In an earlier prompt the model itself turned "tres cientos noventa y seis mil noventa y ocho" into 396908, and for Whisper's "396.098" it once wrote 3998; the same "396.098" came out right another time.
- **On the desktop (mine):** with the library, "trescientos noventa y seis mil noventa y ocho" reads as 396098 (the split spelling "tres cientos" is rejected).
- **Open, moved to ZEO-88:** Whisper sometimes writes digits, which the case set doesn't cover. The user chose turning digits into words before the model reads them over changing the Whisper prompt; which numbers it covers and the `n2words` library (my pick, desktop-tested only) are not decided.

### Iteration 9: a paid-with-no-price example, leave the amount out

- **Changed (two edits at once, at the user's request):** the no-price example `'anota la bencina'` became `'pagué el internet'` (in English, `'log the gas'` became `'paid the internet bill'`), and the `amount` description gained "leave it out if they said none". Commit `6b5979e`.
- **Aimed at:** `missing-new-01` and `missing-amount-04`.
- **Read with care:** the new example is close to `missing-new-01` ("Pagué la luz"), so a pass there says less about other phrasings. No example asks to note a spend without a payment verb any more, so check the cases that do.
- **Not changed:** the parser stays strict for `stress-fillers`; the user finds a looser one difficult to maintain.
- **Result (`movements-2026-12-26T14-33-29-585Z.json`, 114 cases, default penalties):** `expense` 96% [91.7-97.7] ~, `none` 96% [93.0-98.3] ~, `future` 50% (outside the goal). Neither goal row moved to a pass; all runs went from 326 to 323 of 342.
- **Improved:** `missing-new-01` (0/3 to 3/3), `stress-fillers` (1/3 to 3/3), `missing-new-04` (2/3 to 3/3).
- **Regressed:** `missing-item-large` and `stage-new-10` (3/3 to 1/3), `not-expense-08` (2/3 to 0/3), `savings` (3/3 to 0/3).
- **Reading (mine):** the failing runs of `missing-item-large` put the amount in `name` and left `amount` out, and `not-expense-08` now leaves the zero out and drafts it, which fits the "leave it out" sentence. With two edits in one run this is not shown. `missing-amount-04` is still 0/3.

### Iteration 10: no examples in the tool description

- **Changed:** the five examples were removed from the `addNewExpense` description, in both languages. The `E.g.` values of `name` (`'Pan'`) and `amount` (`'cuatro mil quinientos'`) were removed too, at the user's request (commit `7de422f`): the parameters are only described. First commit of the change: `f73fdc8`.
- **Why:** a recommendation the user received: the model tends to copy textual examples.
- **Also changed, after two runs the user stopped (commit `1951c1f`):** the `amount` description went from "Positive pesos in words, exactly as the user said them; leave it out if they said none." to "Only the price the user said, copied as said, in words or digits; leave it out if they said none.", and its error from "must be a number" to "must be only the price the user said". In a stopped run the model sent "DOCE MIL PESOS EN PALABRAS" and then asked for digits. The iteration now changes several things at once.
- **Cases, changed before this run (commit `449caef`):** "Gasté cero pesos en pan" became "Al final no compré el pan"; "Cargué la bip en el metro" became "Pagué la carga de la bip"; "Cargué mil pesos en la bip" is new; the two bip cases are in a new category, `chile`. These three have no earlier result to compare with.
- **Five more `chile` cases (commit `7f5ed51`):** micro, marraquetas, car minder, phone top-up and contribuciones. This run is their first, so report them apart from the shared cases.
- **If it works (user):** the rules that ask for examples (3 to 5 per tool, one value per parameter) get an exception for small models. Until then it is unchanged.
- **Result (`movements-2026-12-26T15-46-24-720Z.json`, 120 cases):** worse. `expense` 87.6% [82.4-91.4] ✗, `none` 93.0% [88.6-95.8] ~, `future` 100% (outside the goal).
- **Against iteration 9 on the 112 shared cases:** `expense` 97% to 87%, `none` 98% to 93%, `future` 50% to 100%; 3 cases improved, 12 regressed.
- **Failures seen:** amounts as "ciento veinte mil euros", "1,000,000 USD", "39,800" or "quinze mil…"; the description's own text sent as the amount (`missing-amount-verb`); "Me corté el pelo", the feria and the photos drafted; the amount put in `name`.
- **Chile cases:** all passed but `chile-marraquetas` (2/3, "quinientos mil pesos"), both bip top-ups included.

### Iteration 11: the amount is in Chilean pesos

- **Changed (commit `d084d17`):** the `amount` description went from "Only the price the user said, copied as said, …" to "Only the price the user said, in Chilean pesos, copied as said, …".
- **Aimed at:** the amounts sent with another currency or format in iteration 10.
- **Changed again after a run the user stopped (commit `598ef5a`):** "in Chilean pesos" became "in pesos", because the model sent "4500 pesos chilenos" as the amount. The word comes from a `CURRENCY_NAME` constant, so a currency setting can change it later.
- **Result (`movements-2026-12-26T17-12-27-187Z.json`, 120 cases):** `expense` 86.4% [81.2-90.4] ✗, `none` 94.7% [90.8-97.1] ~, `future` 100% (outside the goal).
- **Against iteration 10:** all 120 cases shared, 91% to 91%. Against iteration 9 on 112 shared cases: 96% to 91%.
- **Failures seen:** amounts rejected for their format ("39,800 pesos", "1,000,000 pesos", "diez millones de pesos", "quinze mil… pesos"); "120,000 pesos" staged as 120, because the word reader took the comma as a decimal mark; wrong or missing values (`chile-marraquetas`, `stress-stutter`, `missing-item-large`); three non-expenses drafted.

### Iteration 12: the parser reads the model's formats

- **Changed (commit `92d4d0d`; prompt unchanged):** digits may group thousands with commas as well as dots, only in groups of three; a trailing "pesos" or "de pesos" is removed before reading. Digits with any other separator are now rejected instead of going to the word reader, which read "2350.00" as 2350.
- **Aimed at:** the amounts rejected for their format in iteration 11.
- **Result:** not run; removed again in iteration 13 at the user's request.

### Iteration 13: the amount is a number

- **Changed (commit `f6fa007`):** the `amount` parameter went from text to a number, described as "Only the price the user said, in pesos, as digits; leave it out if they said none." Number words are no longer read, the comma grouping and trailing "pesos" of iteration 12 are removed (dot thousands in text stay), and the error says "must be the price in digits".
- **Why (user):** the number examples may have been what confused the conversion earlier.
- **Watch:** a number written with a thousands dot, such as 4.000, arrives as 4 (found in review, not seen in a run).
- **Result (`movements-2026-12-26T21-07-15-493Z.json`, 120 cases):** `expense` 87.0% [81.8-90.9] ✗, `none` 94.7% [90.8-97.1] ~, `future` 100%. 328 of 360 runs.
- **Against iteration 11 on all 120 cases:** 91% to 91%. The eight format failures passed; wrong digits came back (`words-large`, `large-number-07`, `stage-new-12`, `-13`, `-17`, `missing-item-large`, `chile-micro`: 25900 for 25,990, 890 for 800, 64999090 for 649,990).
- **Against iteration 9 on 112 shared cases:** 96% to 92%.
- **Reading (mine):** with no examples in the prompt the model still converts long amounts wrong, so the examples were not what caused the digit errors.

Iteration 13 was reverted at the user's request (commit `65741cf`). The code is back to iteration 11's prompt with iteration 12's parser, a pair that has not been run.

### Iteration 14: converter only, no comma thousands

- **Changed (commit `b8fb89a`; prompt as in iteration 11):** commas no longer group thousands (dots do); a trailing "pesos", "de pesos" or "en pesos" is removed before reading; digits with any other separator never go to the word reader.
- **Not changed:** the user did not take a proposed `amount` wording that asked for words.
- **Result:** pending the run.

### Iteration 15: the error names the comma

- **Changed (commit `2f4483b`):** an amount whose commas group thousands now returns `remove the comma from "…"`; other unreadable amounts, decimal commas included, keep the old error. The rest is iteration 14, which was not run on its own.
- **Probed before (3 seeds each):** "9,000" came back as "9000"; "9,5" as "9.5".
- **Result (`movements-2026-12-26T22-08-16-380Z.json`, 120 cases):** `expense` 93.2% [89.0-95.9] ~, `none` 94.7% [90.8-97.1] ~, `future` 100%. 339 of 360 runs.
- **Against iteration 11 on all 120 cases:** 91% to 94%; `large-number-02`, `-08`, `stress-zeros` and `stress-expense-02` went from 0/3 to 3/3. The comma error was returned in 10 runs.
- **Against iteration 9 on 112 shared cases:** 96% to 95%.
- **Failing:** `stage-new-09` ("quinze"), `missing-item-large` (amount "23500.00", also in the name), `chile-marraquetas` and `stress-stutter` ("quinientos pesos" for mil quinientos), `stress-long-number`, and three non-expenses drafted.

### Iteration 9 rerun on the 120 cases

- **Changed:** nothing kept. `model.ts` and `amount-words.ts` were set to commit `6b5979e` for one run, on the current cases, then restored (user's request, to compare on the same cases).
- **Result (`movements-2026-12-26T22-22-43-150Z.json`):** `expense` 96.0% [92.5-98.0] ~, `none` 98.2% [95.4-99.3] ✓, `future` 50% (outside the goal). 344 of 360 runs.
- **Iteration 15 against it, same 120 cases:** 96% to 94%; 5 improved (`stage-new-10`, `chile-cuidador`, `numbers-10`, `income`, `savings`) and 8 regressed (`stage-new-09`, `missing-item-large`, `stress-stutter`, `stress-long-number`, `chile-marraquetas`, `not-expense-06`, `-07`, `numbers-13`).

### Iteration 16: every word of the price

- **Changed (commit `0335528`):** the `amount` description went from "Only the price the user said, in pesos, copied as said, in words or digits; leave it out if they said none." to "Every word of the price, exactly as the user said it; leave it out if they said none." The currency name is no longer in it, so the unused `CURRENCY_NAME` was removed (Claude's choice).
- **Probed before (first answer only, 10 seeds, five cases that failed in iteration 15):** right amounts went from 8 to 37 of 50 (`chile-marraquetas` 1 to 9, `stress-stutter` 4 to 7, `stress-long-number` 1 to 10, `stage-new-09` 0 to 9, `missing-item-large` 2 to 2). Two other sentences scored 23 and 20.
- **Limit of the probe:** the five cases were picked because they failed, so it says nothing about the other cases.
- **Result (`movements-2026-12-27T02-52-35-352Z.json`, 120 cases):** `expense` 95% ~ (not proven either way), `none` 88%, `future` 100%. 331 of 360 runs.
- **Against iteration 15, same 120 cases:** 94% to 92%. `chile-marraquetas` and `stage-new-09` went from 0/3 to 3/3; `missing-amount-verb` and `numbers-02`, `-09`, `-10`, `-14` went from 3/3 to 0/3. The `numbers` category fell from 93% to 64%.
- **Against iteration 9:** 96% to 92%.
- **Failing:** non-expenses with numbers in them are now drafted or sent to the tool; on "Compré pan en la panadería" the model fills `amount` with other text instead of leaving it out.

### Iteration 17: the amount must be a number the user said

- **Changed (commit `12af076`):** code only; the prompt and descriptions are iteration 16's. The `addNewExpense` tool accepts an amount only if its value is one of the whole numbers in the message, in words or digits. Otherwise it returns `Incorrect number. Did you mean "…"? If it is not a price, leave amount out.`, or `No price was said. Leave amount out.` when the message has no number; a second wrong amount is staged empty.
- **Also changed:** "millón y medio" is spelled out before reading, because the Spanish reader took it as 500000.
- **Checked without the model:** the reader finds the expected amount in all 50 cases that have one.
- **Result:** not run yet.

### Iteration 17 result

- **Result (`movements-2026-12-29T19-19-59-670Z.json`, 120 cases):** 332 of 360 runs, `expense` 96%, `none` 88%. Against iteration 16: one more run.
- **Why it did little:** an amount was rejected in 12 runs and the model called again in 1; the others ended with no draft.

### Iteration 18: iteration 9's prompt, and empty fields for what was not said

- **Changed (commit `1bb5d47`), two things at once at the user's request:** the tool description, `name` and `amount` are those of commit `6b5979e` (iteration 9, with its examples). An amount the user did not say, and a name with no word in the message (same first three letters counts), are staged empty; the amount errors are gone.
- **Telling them apart:** a report keeps what the model sent and what was staged, so what the checks emptied can be counted.
- **Known:** `missing-amount-verb` is graded on what the model sends, so it fails even when the draft's amount is empty.
- **Result:** no finished report before iteration 19.

### Iteration 19: longer example items, names matched by Levenshtein distance

- **Changed (commit `83b1c48`), two things:** the five example items and the `name` example are longer words (humidificador, amortiguadores, ortodoncia, enciclopedia, impermeable), and the repair example's reason now reads "what something cost". A name is kept when a word of it is within half the longer word's length of a word in the message.
- **Why:** with everyday items ("Pan", "Curso") a copied name passed the check, because short words sit close to many others. None of the five new words matches any of the 120 messages.
- **Known:** short words still match loosely.
- **Result (`movements-2026-12-29T20-26-52-313Z.json`, 120 cases):** 334 of 360 runs, `expense` 92%, `none` 95%, `future` 75%.
- **Against iteration 17, same 120 cases:** 92% to 93%; 8 improved (`missing-amount-verb`, `stress-expense-02`, `not-expense-06`, `-07`, `numbers-02`, `-09`, `-13`, `-14`) and 9 regressed (`stage-new-10`, `missing-item`, `missing-new-03`, `stress-fillers`, `chile-bip-amount`, `chile-cuidador`, `not-expense-08`, `stress-none-02`, `income`).
- **Against iteration 9:** 96% to 93%.
- **The checks:** 8 amounts and 3 names emptied. None of the five new example names was sent for another message.
- **Failing most:** the price goes into `name` and no amount is sent ("Gasté cinco mil pesos", "quinientos pesos al que cuida autos").

### Iteration 20: iteration 9's examples again, with the checks

- **Changed (commit `d0a1613`):** the five examples and the `name` example are those of commit `6b5979e` again, so the whole prompt is iteration 9's. The name and amount checks of iterations 18 and 19 stay.
- **Why:** iteration 19 lost expenses that iteration 9 passed, and this prompt had not been run with the checks.
- **Known:** a copied example name such as "Pan" or "Curso" can pass the name check, because short words sit close to many others.
- **Result (`movements-2026-12-30T02-02-05-597Z.json`, 120 cases):** 344 of 360 runs, `expense` 96% ~, `none` 98% ✓, `future` 50%.
- **Against iteration 9, same 120 cases:** equal in every category, no case improved or regressed.
- **Against iteration 19:** 93% to 96%; 7 improved, 1 regressed (`savings`).
- **The checks:** 5 amounts emptied, none of them a right value (2 in `stage-new-10`, 3 in `numbers-10`), and 4 names: "Reparación de la moto" once (copied from an example) and "Comida" for "Gasté cinco mil pesos" three times.

### Iteration 21: thinking on

- **Changed:** nothing in the app; the eval ran with `--thinking`.
- **Result (`movements-2026-12-30T13-50-41-739Z.json`, 120 cases):** 345 of 360 runs, `expense` 92% ~, `none` 99% ✓, `future` 100%. Median 7.5 s per run on the desktop, against 2.2 s with thinking off.
- **Against iteration 20:** 6 improved (`stage-new-10`, `missing-item-large`, `chile-cuidador`, `numbers-10`, `income`, `savings`) and 11 regressed, most with a long amount misread or not sent.
- **Runaways:** 3 runs repeated the call 70 to 222 times in one answer and took 3 to 4 minutes.

### Iteration 22: one retry for a wrong amount

- **Changed (commit `834d80a`):** a wrong amount goes back once with the message's numbers, without the model's thinking and with the amount as `REDACTED`; a dropped amount is told to the user.
- **Why (small tests on one message, thinking on):** the retry fixed 4 of 4 wrong amounts with the thinking removed and the amount left out or redacted, 2 of 4 with only the thinking removed, and 0 of 4 with the thinking kept.
- **Result (`movements-2026-12-30T15-12-35-224Z.json`, thinking off, 142 cases):** 394 of 426 runs, median 2.2 s on the desktop.
- **Against iteration 20, same 120 cases:** `expense` 96% to 98% ~, `none` 98% ✓ (equal), `future` 50%. 3 improved (`stage-new-10`, `missing-item-large`, `chile-cuidador`), 1 regressed (`missing-new-04`); the intervals overlap.
- **Retries:** 34 runs. It filled a right amount in 6 that would have been empty, and in 1 (`scrambled-11`) it offered the only number in the message and the model took it: a wrong amount where the card would have been empty.

### Baseline of the `number-scrambled` cases

Added after iteration 22's change (commit `1d35afb`), so they have their own baseline, from the same run.

- **`expense` (12 cases):** 72%. Amounts in digits were written as words and mangled (`scrambled-01`, `-03`, `-04`).
- **`none` (10 cases):** 70%. Failing: `scrambled-none-01`, `-04`, `-07`.

### Iteration 23: the rejected amount left out, and the description of the error

- **Changed (commit `91567bc`), two things at once at the user's request:** on a retry the rejected amount is left out of the kept call instead of written as `REDACTED`, and the tool description says the error says "what to fix", not "the invalid fields". The first only touches retries; the second is in every prompt.
- **Result:** not run yet.

### Iteration 24: lost money, and the no-price example

- **Changed (commit `09d483d`), two wordings at once:** the tool is also called when money went on something or was lost, and the example with no price says "they didn't say how much it cost". Lost money counts as an expense (user). Cases `lost-money` and `lost-keys` added, without a baseline.
- **Why (reasoning of the failed cases with thinking on):** money that "went" on something was read as a loss and not as spending, and the no-price example was applied to messages that did say an amount.
- **Result:** not run yet; iteration 23 has not been run either.

### Iteration 25: losses, digits, and numbers that weren't paid

- **Changed (commit `34d2e0e`), four wordings at once at the user's request, so a run can't tell them apart:** the system prompt says expenses are money paid or lost; `name` is what the money went on; `amount` is copied as written, in digits or words; and the tool is not for a number or price when no money was paid or lost. Case `stolen-money` added, without a baseline.
- **A fifth wording, in a later commit:** the call still happens "even if the item and the price are missing" (before: "even if the price is missing").
- **Why (reasoning of the failed cases with thinking on):** amounts in digits were rewritten as words and mangled, and shop prices and order numbers were read as purchases.
- **Result:** not run yet; iterations 23 and 24 have not been run either.

### Case change: a wish to record is now a call

"Quiero anotar un gasto" moved from `none` (`not-expense-09`, no call) to `expense/missing-data` (`wish-to-record`, a card with no amount), because excluding it only adds friction to the model (user). It has no baseline, and `none` has one case fewer.

### Iterations 23 to 25, measured together

Thinking off, 3 runs, 145 cases (`movements-2026-12-30T16-05-15-942Z.json`), against iteration 22 on the 141 shared cases.

| Feature | Iteration 22 | Now |
|---|---|---|
| expense (71) | 93% | 95% |
| none (66) | 94% | 82% |
| future (4) | 50% | 67% |

- **Better:** `scrambled-01`, `03`, `04` and `chile-cuidador` went to 3/3; on `03` and `04` only after the retry. `lost-money`, `stolen-money` and `wish-to-record` pass.
- **Worse:** `none` now gets cards for small talk, counts and measures, several with no amount and some named after a prompt example ("Internet", "la reparación de la moto"). `lost-keys` gets a card. `missing-new-02` sends "ninguno" as the amount; its card is still right.
- **Likely cause, not isolated:** "even if the item and the price are missing" lets the model call with nothing to record.

### Iteration 26: the prompt of iteration 22 again

- **Changed:** the system prompt, the tool description, its argument descriptions and its examples are iteration 22's text again (user's request). The code checks and the retry stay as they were, including the rejected amount left out, and the cases stay, including lost and stolen money, which this prompt doesn't mention.
- **Why:** iterations 23 to 25 made cards for messages with nothing to record.
- **Result:** not run yet.

### Iteration 27: the amount in digits or words

- **Changed:** on iteration 22's prompt, only the amount description: "Positive pesos, copied exactly as the user wrote them, in digits or words; leave it out if they said none." (before: "Positive pesos in words, exactly as the user said them; ...").
- **Why (Claude's reading of iterations 23 to 25, where five wordings changed at once):** `scrambled-03` and `04` (amounts in digits) went from 0/3 to 3/3, with the model copying the digits on the retry. In the same run `scrambled-02` and `07` (amounts in words) went from 3/3 to 1/3.
- **Result:** 145 cases, thinking off (`movements-2026-12-30T16-41-07-288Z.json`). On the 141 cases shared with iteration 22: expense 93% to 94%, none 94% to 93%, total 92% to 92%, all inside the interval. `number-scrambled` expense went from 72% to 86%. `lost-money` and `stolen-money` pass without any wording about losses; `wish-to-record` gets no call.
- **Seen in the retries (cause not isolated):** 13 of 26 expense retries sent no amount, against 3 of 19 in iteration 22 and 3 of 28 in iterations 23 to 25.

### Iteration 28: the description of the error again

- **Changed:** only the tool description says the error says "what to fix", not "the invalid fields".
- **Why (Claude's guess):** after iteration 27, 13 of 26 expense retries sent no amount, and "invalid fields" may read as "remove that field".
- **Result:** not run yet.

### Iteration 29: thinking on the retry

- **Changed:** the call that follows a rejected one runs with thinking on (user), in the app and so in the eval.
- **Result:** not run yet. Iteration 28 was not run either, so a run measures both at once.

### Iterations 28 and 29, measured together

145 cases (`movements-2026-12-30T19-28-28-329Z.json`), against iteration 27: expense 93% to 92%, none 92% to 92%, total 91% to 91%, all inside the interval.

- **Retried expense runs (26):** the card's amount was correct in 12 (19 before), blank although one was said in 6 (7 before), and a wrong number in 8 (0 before). `number-scrambled` expense went from 86% to 67%.
- **Better:** `missing-item-large`, `chile-cuidador`, `scrambled-03` and `savings` pass.
- **Time (desktop):** the median retried run went from 5.9 s to 10.4 s, and the slowest was 58 s.
