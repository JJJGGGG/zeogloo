# Agent benchmark

How well the movements agent turns one user message into the right `addNewExpense` call, and how to repeat the measure after a change. Setup, running and the case format are in `evals/README.md`. The plan is in `docs/plans/agent-improvement-plan.md`. Runs before the slimmed agent (2026-11-27), and the first slimmed-agent runs on the earlier 12 cases (2026-11-29), are in `docs/benchmarks/legacy/agent-benchmark.md`.

## When to rerun it

- After changing the system prompt or a tool description, parameter or result (`src/features/agent/model.ts`). Run it before and after (`.claude/rules/agent/agent-prompts.md`).
- After changing the model (`QWEN_MODEL_NAME` in `src/config/app-config.ts`) or the sampling settings (`src/utils/llama/llama-language-model.ts`, mirrored in `evals/llama-server-ask-llm.ts`).
- After adding cases for a phrasing that failed in real use.

## Adding a feature

- Rerun the existing cases and compare them with the metrics already recorded, to check the new feature broke nothing.
- Add the new feature's cases and record their first results as that feature's baseline. Later changes to the feature are compared against it.
- Don't mix the two: the old cases keep their own baseline, and the new cases get theirs.

## Reading the results

- Each case runs 3 times (seeds 1000–1002). A run passes only if every check passes.
- Look at the failed runs in the console, not only the rate. The JSON report in `evals/results/` (gitignored) has every tool call's arguments and results, and the raw model answer.
- Each report names the loaded GGUF (`model`) and whether thinking was on (`thinking`). For a thinking run, also note the server's `--reasoning-budget`.
- Desktop timings only compare runs with each other. Speed and RAM on the phone are checked by hand (`.claude/rules/dev-tooling.md`).
- The runs are seeded but not fully deterministic. A change of one run in a case is noise.

## Model choice

The app runs **Qwen3.5 2B** (`unsloth/Qwen3.5-2B-GGUF`, `Qwen3.5-2B-Q4_K_M.gguf`, 1.28 GB) with thinking off, chosen by the user on 2026-12-12. The reasons and trade-offs are in "Current decision".

### Legacy runs (summary)

Same prompt, cases and seeds; 18 single-turn cases × 3 runs; desktop CPU timings. Details per run are in the legacy file.

| Model | Score | Time per turn (median) | Outcome |
|---|---|---|---|
| Qwen2.5 1.5B | 33/54 | 3.1 s | Main model (A1) |
| Qwen3 1.7B, thinking, budget 1024 | 32/54 | 27 s | Too slow at this budget |
| Qwen3 1.7B, thinking, budget 256 | 32/54 | 26.3 s | Candidate |
| Qwen3 1.7B, thinking, budget 128 | 28/54 | 17.1 s | Candidate |
| Qwen3 1.7B, thinking, budget 64 | 24/54 | 11.2 s | Ruled out (copies examples) |
| Qwen2.5 3B | 31/54 | 5.0 s | Ruled out (size didn't help) |
| Qwen3 0.6B, thinking | 21/54 | 13.6 s | Ruled out |
| Qwen3 1.7B, no thinking | 17/54 | 4.2 s | Ruled out |

With the rewritten examples (reasons, run examples), Qwen3 1.7B at budget 256 reached 38/54, at 35.9 s per turn.

## Results (slimmed agent, updated cases)

19 cases × 3 runs (57 runs) per model, seeds 1000–1002, prompt unchanged. A request is one user message, so its time includes every model turn in it. Times are desktop CPU and only compare runs with each other.

| Date | Model | Feature | Change | Score | Time per request (median) | Time per request (avg) |
|---|---|---|---|---|---|---|
| 2026-12-11 | Qwen2.5 1.5B | Add an expense | Thinking off | 27/57 (47%) | 1.0 s | 1.2 s |
| 2026-12-11 | Qwen2.5 3B | Add an expense | Thinking off | 49/57 (86%) | 2.3 s | 2.8 s |
| 2026-12-11 | Qwen3 1.7B | Add an expense | Thinking, budget 256 | 44/57 (77%) | 9.6 s | 10.2 s |
| 2026-12-11 | Qwen3 1.7B | Add an expense | Thinking, budget 128 | 45/57 (79%) | 7.4 s | 7.7 s |
| 2026-12-11 | NVIDIA Nemotron 3.5 Bolt E4B (`Nemotron-3.5-Bolt-E4B-Q4_K_M.gguf`, 6.18 GB) | Add an expense | Thinking, no budget cap | 57/57 (100%) | 16.1 s | 22.1 s |
| 2026-12-11 | NVIDIA Nemotron 3 Nano 4B (`NVIDIA-Nemotron3-Nano-4B-Q4_K_M.gguf`, 2.84 GB) | Add an expense | Thinking off | 33/57 (58%) | 2.9 s | 3.3 s |
| 2026-12-11 | NVIDIA Nemotron 3 Nano 4B | Add an expense | Thinking, budget 256 | 47/57 (82%) | 19.3 s | 22.5 s |
| 2026-12-11 | NVIDIA Nemotron 3.5 Bolt E4B | Add an expense | Thinking, budget 256 | 57/57 (100%) | 15.7 s | 19.6 s |
| 2026-12-11 | TurinTech Nemotron 3.5 Bolt E4B "Artemis" Q3_K_XL (`turintech/Nemotron-3.5-Bolt-E4B-Artemis-GGUF`, `Nemotron-3.5-Bolt-E4B-Artemis-Q3_K_XL.gguf`, 4.22 GB, a third-party quantization of Bolt) | Add an expense | Thinking, budget 256 | 53/57 (93%) | 16.1 s | 19.4 s |
| 2026-12-12 | Qwen3.5 4B (`unsloth/Qwen3.5-4B-GGUF`, `Qwen3.5-4B-Q4_K_M.gguf`, 2.74 GB) | Add an expense | Thinking off | 51/57 (89%) | 5.2 s | 6.0 s |
| 2026-12-12 | Qwen3.5 4B (`unsloth/Qwen3.5-4B-GGUF`, `Qwen3.5-4B-Q4_K_M.gguf`, 2.74 GB) | Add an expense | Thinking, budget 256 | 55/57 (96%) | 21.4 s | 26.4 s |
| 2026-12-12 | Qwen3.5 2B (`unsloth/Qwen3.5-2B-GGUF`, `Qwen3.5-2B-Q4_K_M.gguf`, 1.28 GB) | Add an expense | Thinking off | 48/57 (84%) | 2.5 s | 2.7 s |
| 2026-12-12 | Qwen3.5 2B (`unsloth/Qwen3.5-2B-GGUF`, `Qwen3.5-2B-Q4_K_M.gguf`, 1.28 GB) | Add an expense | Thinking, budget 256 | 47/57 (82%) | 9.5 s | 11.4 s |
| 2026-12-12 | Google Gemma 4 E2B (`unsloth/gemma-4-E2B-it-GGUF`, `gemma-4-E2B-it-Q4_K_M.gguf`, 3.11 GB) | Add an expense | Thinking off | 42/57 (74%) | 1.6 s | 1.5 s |
|  | Google Gemma 4 E2B (`unsloth/gemma-4-E2B-it-GGUF`, `gemma-4-E2B-it-Q4_K_M.gguf`, 3.11 GB) | Add an expense | Thinking, budget 256: not run (the thinking-off run already failed on tool-call format) |  |  | |
| 2026-12-12 | Google Gemma 3 4B (`unsloth/gemma-3-4b-it-GGUF`, `gemma-3-4b-it-Q4_K_M.gguf`, 2.49 GB) | Add an expense | Thinking off | 16/57 (28%) | 3.8 s | 4.0 s |
| 2026-12-12 | Liquid AI LFM2 2.6B Exp (`LiquidAI/LFM2-2.6B-Exp-GGUF`, `LFM2-2.6B-Exp-Q4_K_M.gguf`, 1.64 GB) | Add an expense | Thinking off | 19/57 (33%) | 8.1 s | 9.6 s |
| 2026-12-12 | Liquid AI LFM2 2.6B (`LiquidAI/LFM2-2.6B-GGUF`, `LFM2-2.6B-Q4_K_M.gguf`, 1.56 GB) | Add an expense | Thinking off | 24/57 (42%) | 5.3 s | 6.2 s |
| 2026-12-12 | NVIDIA Llama-3.1-Nemotron-Nano-4B-v1.1 (`lmstudio-community/Llama-3.1-Nemotron-Nano-4B-v1.1-GGUF`, `Llama-3.1-Nemotron-Nano-4B-v1.1-Q4_K_M.gguf`, 2.78 GB) | Add an expense | Did not run: `llama-server` (build 12800, `--jinja`) fails to load it with a chat template parsing error |  |  |  |

### Rerun of the kept models (2026-12-12)

20 cases × 3 runs (60 runs), including `missing-item-register`. `llama-server` was built from the llama.cpp tag `b13151`, the one `llama.rn` 0.13.0 bundles; the table above used build 12800. Without the new case, each model scored the same as above, except Qwen3.5 4B with thinking (56/57, before 55/57).

| Model | Thinking | Score | Without the new case | Time per request (median / avg) |
|---|---|---|---|---|
| Qwen2.5 1.5B | Off | 29/60 (48%) | 27/57 | 1.0 s / 1.2 s |
| Qwen2.5 3B | Off | 52/60 (87%) | 49/57 | 2.4 s / 2.8 s |
| Qwen3.5 2B | Off | 51/60 (85%) | 48/57 | 2.1 s / 2.3 s |
| Qwen3.5 4B | Off | 54/60 (90%) | 51/57 | 4.5 s / 5.0 s |
| Qwen3.5 4B | Budget 256 | 59/60 (98%) | 56/57 | 16.4 s / 20.6 s |

### Phone measurements (2026-12-12)

Motorola test phone, `llama.rn` 0.13.0, development build, Whisper small loaded. Times are the language model only (Whisper takes about 14 s more for a 4 s recording), from a temporary log that is not in the repo. RAM is PSS from `adb shell dumpsys meminfo`. The sentence is the `clean-food` case.

| Model | First request after opening the app | Later requests | PSS |
|---|---|---|---|
| Qwen2.5 1.5B | 17.9 s | 3.8 s, 3.7 s | 3.5 GB |
| Qwen3.5 2B | 27.3 s (42.8 s on the first start after the download) | 6.9 s, 7.0 s, and 7.5 s with another sentence | 4.2 GB |

- The first request reads the system prompt and tools (20.6 s of the 27.3 s on the 2B). `llama.rn` keeps that in memory while the app is open, also for a different sentence.
- In a later request almost all the time is writing the answer (about 40 tokens at 6.3 tokens/s on the 2B), so a shorter prompt would mostly help the first request.
- The 1.5B once read 4.6 GB of PSS with 1.2 GB in swap; after a force stop it started at 3.45 GB. The cause is not known, and neither is why it is above the 2.7 GB measured with the older `llama.rn` (below).
- Estimates for the models not measured (Claude's, a straight line through the two measured models against their desktop times, so rough, and roughest for thinking): Qwen2.5 3B about 7 s, Qwen3.5 4B about 13 s, Qwen3.5 4B with thinking about 36 s.

- Scores follow the final rules: a staged name never fails a run (it only raises a warning), stage cases need exactly one tool call, and the five missing-information cases check the arguments of the model's first call. The first seven runs were recomputed from their saved reports with these rules, so their own summary lines are older; the script isn't in the repo.
- Bolt was run without a thinking cap and with a budget of 256. The reports don't record the budget, so these rows come from how each server was started. Both Nemotron models load in the desktop `llama-server` (build 12800). `llama.rn` support on the phone is not checked.
- Phone measurements (Motorola, about 7.3 GB of RAM in total, development build, Whisper small loaded, taken with `adb shell dumpsys meminfo com.jjjgggg.zeogloo`):
  - Qwen2.5 1.5B: PSS 2.70 to 2.72 GB, stable.
  - Qwen3.5 4B: PSS peaked at about 4.8 GB. RSS fell from 4.8 GB to 0.85 GB and swap rose to about 4 GB. The phone was left with 0.67 GB of available RAM and swap at 92% (5.0 of 5.5 GB). The agent died in the middle of a test; it was not confirmed with logcat that lmkd killed it. With a complete sentence it built a correct draft.
  - Qwen3.5 2B: PSS rose from 2.52 GB to 2.72 GB and then to 2.91 to 2.92 GB, where it stayed; RSS reached about 2.92 GB and swap PSS stayed near 80 MB. That is about 0.2 GB more than the 1.5B and far below the 4B. The reading was taken from a screenshot of the `dumpsys` loop, without noting at which step of the test each value came.
  - Not verified: the 4B does not fit with room to spare next to Whisper on this phone; a release build would use somewhat less; loading Whisper and the LLM one at a time would save about 0.5 to 1 GB but means reloading on every dictation.

## Candidates

The grouping below is my proposal (Claude's), not yet confirmed by the user, except that the user likes Qwen3.5 4B without thinking. My criteria: a model is discarded when it is below the 75% target, or when another model beats it on both score and time. Times are desktop CPU, median / average per request.

### Kept

| Model | Thinking | Score | Time per request (median / avg) |
|---|---|---|---|
| Qwen3.5 4B (2.74 GB) | Off | 51/57 (89%) | 5.2 s / 6.0 s |
| Qwen2.5 3B | Off | 49/57 (86%) | 2.3 s / 2.8 s |
| Qwen3.5 2B (1.28 GB) | Off | 48/57 (84%) | 2.5 s / 2.7 s |
| Qwen3.5 4B (2.74 GB) | Budget 256 | 55/57 (96%) | 21.4 s / 26.4 s |
| Artemis Q3_K_XL (4.22 GB) | Budget 256 | 53/57 (93%) | 16.1 s / 19.4 s |

### On hold

| Model | Score | Time per request (median / avg) | Why it waits |
|---|---|---|---|
| Nemotron 3.5 Bolt E4B (6.18 GB) | 57/57 (100%) at budget 256 and with no cap | 15.7 s / 19.6 s (budget 256) | The file is probably too big next to Whisper on an 8 GB phone; needs a phone test. |
| Gemma 4 E2B (3.11 GB) | 42/57 (74%) | 1.6 s / 1.5 s | Most failures are tool calls that `llama-server` does not parse; it returns only if that format is fixed. |

### Discarded

| Model | Thinking | Score | Time per request (median / avg) | Why |
|---|---|---|---|---|
| Nemotron Nano v1.1 (2.78 GB) | Off | did not run | n/a | `llama-server` fails to load its chat template. |
| Gemma 3 4B | Off | 16/57 (28%) | 3.8 s / 4.0 s | Writes tool calls in a format that is not parsed. |
| LFM2 2.6B Exp | Off | 19/57 (33%) | 8.1 s / 9.6 s | Same format problem: 50 of 57 runs without a tool call. |
| LFM2 2.6B | Off | 24/57 (42%) | 5.3 s / 6.2 s | Same format problem: 51 of 57 runs without a tool call. |
| Qwen2.5 1.5B | Off | 27/57 (47%) | 1.0 s / 1.2 s | The fastest, but far below the target. |
| Nemotron 3 Nano 4B | Off | 33/57 (58%) | 2.9 s / 3.3 s | Below the target. |
| Nemotron 3 Nano 4B | Budget 256 | 47/57 (82%) | 19.3 s / 22.5 s | Qwen3.5 4B with thinking scores higher in a similar time. |
| Qwen3 1.7B | Budget 128 | 45/57 (79%) | 7.4 s / 7.7 s | Qwen3.5 2B without thinking scores higher in a third of the time. |
| Qwen3 1.7B | Budget 256 | 44/57 (77%) | 9.6 s / 10.2 s | Same reason. |
| Qwen3.5 2B | Budget 256 | 47/57 (82%) | 9.5 s / 11.4 s | Its own run without thinking scores higher and is about four times faster. |

### Current decision

**Qwen3.5 2B with thinking off** (user, 2026-12-12).

- It scores 85% (51/60), above the 75% target; Qwen2.5 1.5B, the model before, scores 48%. In the failed 1.5B runs that were read, it wrote the call as text or did not call the tool, and sometimes staged a second expense taken from the prompt examples.
- Qwen2.5 3B scores about the same (52/60) with a much larger file (2.1 GB).
- Qwen3.5 4B scores more (90%, and 98% with thinking), but is estimated at about 13 s and 36 s per expense, and its RAM nearly ran out in the earlier phone test.

What it costs:

- **Time:** the user's target for the agent is 5 s per expense, Whisper not counted. The 2B takes about 7 s, and about 27 s on the first one after opening the app.
- **RAM:** about 0.7 GB more than the 1.5B. The app stayed open in the four requests measured; phones with less memory than the test phone are not checked.
- **Known failures on desktop:** `words-large`, `missing-amount` and `income` fail in all 3 runs, and it copies "bencina" from the tool description as the name when the user says no item.
- The SCRUM-73 parse error did not show up in SCRUM-73's last tests with `llama.rn` 0.13.0, and none was reported in this session's phone test.

Left for later: raising accuracy to 95% (SCRUM-74), and shorter times, for example by keeping the read prompt between app starts (not tried).

## Failures and possible fixes

Failures are counted with the final rules over the 17 runs of 57 (2026-12-11 and 2026-12-12). The groups and the fixes are my proposals (Claude's), not decisions. A fix that changes a prompt or a tool description needs the exact before and after approved first, and an eval run before and after (`.claude/rules/agent/agent-prompts.md`). Each iteration is recorded in its own file under "Iterations" below.

### Failure groups

| Group | Cases | Failed runs, by model |
|---|---|---|
| A. Asks instead of calling the tool when the amount is missing | `missing-amount`, `missing-amount-verb`, `zero-amount`, `missing-item` | Qwen3.5 4B (thinking off) 6, Qwen3.5 2B (off) 3, Artemis 4, Qwen3.5 4B (budget 256) 2 |
| B. Calls the tool when it should not | `income` (staged as an expense, e.g. "Sueldo" 300000), `delete-last` (called with empty fields) | Qwen2.5 3B 6, Qwen3.5 2B 3; `income` fails 16 times across 7 models |
| C. Spoken number converted wrong | `words-large` ("veinticinco mil novecientos noventa" sent as 25900 or 21590) | Qwen3.5 2B 3, Qwen2.5 3B 1, Qwen2.5 1.5B 3 |
| D. Made-up name or empty amount | `missing-item` | Qwen2.5 3B 1 (name "Cupones de descuento", empty amount) |
| E. Tool call written in a format `llama-server` does not parse | almost every stage case | Gemma 4 E2B, Gemma 3 4B, both LFM2 models |

For the models kept (see "Candidates"), Qwen3.5 4B without thinking fails only in group A (6 runs), and Bolt fails nowhere.

### Possible fixes

- **A.**
  - The system prompt says both "call addNewExpense ... even if something is missing" and "if a value is missing, reply ... asking the user to say the whole expense again", and the models follow the second.
  - Option 1: reword that sentence so one rule remains.
  - Option 2: leave the prompt and change the expectations when the partial-drafts card (Jira) lands.
- **B.**
  - Option 1: add an income example with no tool call, using a phrase that is not a case sentence. It costs tokens of the prompt budget.
  - Option 2: accept it, because the user sees the draft and the agent never saves.
- **C.**
  - Option 1: add a large spoken number to the examples.
  - Option 2: convert spoken numbers in code, outside the model. It is more reliable but a new function (a Spanish number parser) and needs its own plan.
- **D.** One run only; no fix proposed yet.
- **E.** Not fixable from the app code. It depends on the llama.cpp version and on the parser in `llama.rn`, which has not been checked.

## Iterations

Each piece of work from here on has its own file in `docs/benchmarks/agent-benchmark/`, numbered in order, with its baseline and iterations. The first is `01-baseline-improval.md`.
