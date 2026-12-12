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

## Model choice (summary of the legacy runs)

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

| Date | Model | Feature | Change | Score | Time per request (median) | Time per request (avg) | Report |
|---|---|---|---|---|---|---|---|
| 2026-12-11 | Qwen2.5 1.5B | Add an expense | Thinking off | 27/57 (47%) | 1.0 s | 1.2 s | `movements-2026-12-11T21-18-38-993Z.json` |
| 2026-12-11 | Qwen2.5 3B | Add an expense | Thinking off | 49/57 (86%) | 2.3 s | 2.8 s | `movements-2026-12-11T21-22-20-603Z.json` |
| 2026-12-11 | Qwen3 1.7B | Add an expense | Thinking, budget 256 | 44/57 (77%) | 9.6 s | 10.2 s | `movements-2026-12-11T21-32-35-600Z.json` |
| 2026-12-11 | Qwen3 1.7B | Add an expense | Thinking, budget 128 | 45/57 (79%) | 7.4 s | 7.7 s | `movements-2026-12-11T21-45-39-332Z.json` |
| 2026-12-11 | NVIDIA Nemotron 3.5 Bolt E4B (`Nemotron-3.5-Bolt-E4B-Q4_K_M.gguf`, 6.18 GB) | Add an expense | Thinking, no budget cap | 57/57 (100%) | 16.1 s | 22.1 s | `movements-2026-12-11T22-09-06-838Z.json` |
| 2026-12-11 | NVIDIA Nemotron 3 Nano 4B (`NVIDIA-Nemotron3-Nano-4B-Q4_K_M.gguf`, 2.84 GB) | Add an expense | Thinking off | 33/57 (58%) | 2.9 s | 3.3 s | `movements-2026-12-11T22-19-45-801Z.json` |
| 2026-12-11 | NVIDIA Nemotron 3 Nano 4B | Add an expense | Thinking, budget 256 | 47/57 (82%) | 19.3 s | 22.5 s | `movements-2026-12-11T22-42-56-927Z.json` |
| 2026-12-11 | NVIDIA Nemotron 3.5 Bolt E4B | Add an expense | Thinking, budget 256 | 57/57 (100%) | 15.7 s | 19.6 s | `movements-2026-12-11T23-06-07-512Z.json` |
| 2026-12-11 | TurinTech Nemotron 3.5 Bolt E4B "Artemis" Q3_K_XL (`turintech/Nemotron-3.5-Bolt-E4B-Artemis-GGUF`, `Nemotron-3.5-Bolt-E4B-Artemis-Q3_K_XL.gguf`, 4.22 GB, a third-party quantization of Bolt) | Add an expense | Thinking, budget 256 | 53/57 (93%) | 16.1 s | 19.4 s | `movements-2026-12-11T23-31-52-864Z.json` |
| 2026-12-12 | Qwen3.5 4B (`unsloth/Qwen3.5-4B-GGUF`, `Qwen3.5-4B-Q4_K_M.gguf`, 2.74 GB) | Add an expense | Thinking off | 51/57 (89%) | 5.2 s | 6.0 s | `movements-2026-12-12T00-16-17-722Z.json` |
| — | Qwen3.5 4B (`unsloth/Qwen3.5-4B-GGUF`, `Qwen3.5-4B-Q4_K_M.gguf`, 2.74 GB) | Add an expense | Thinking, budget 256 | not tested | not tested | not tested | — |
| 2026-12-12 | Qwen3.5 2B (`unsloth/Qwen3.5-2B-GGUF`, `Qwen3.5-2B-Q4_K_M.gguf`, 1.28 GB) | Add an expense | Thinking off | 48/57 (84%) | 2.5 s | 2.7 s | `movements-2026-12-12T00-25-01-706Z.json` |
| — | Qwen3.5 2B (`unsloth/Qwen3.5-2B-GGUF`, `Qwen3.5-2B-Q4_K_M.gguf`, 1.28 GB) | Add an expense | Thinking, budget 256 | not tested | not tested | not tested | — |
| 2026-12-12 | Google Gemma 4 E2B (`unsloth/gemma-4-E2B-it-GGUF`, `gemma-4-E2B-it-Q4_K_M.gguf`, 3.11 GB) | Add an expense | Thinking off | 42/57 (74%) | 1.6 s | 1.5 s | `movements-2026-12-12T00-30-32-327Z.json` |
| — | Google Gemma 4 E2B (`unsloth/gemma-4-E2B-it-GGUF`, `gemma-4-E2B-it-Q4_K_M.gguf`, 3.11 GB) | Add an expense | Thinking, budget 256 | not tested | not tested | not tested | — |

- Scores follow the final rules: a staged name never fails a run (it only raises a warning), stage cases need exactly one tool call, and the five missing-information cases check the arguments of the model's first call. The first seven runs were recomputed from their saved reports with these rules, so their own summary lines are older; the script isn't in the repo.
- Bolt was run without a thinking cap and with a budget of 256. The reports don't record the budget, so these rows come from how each server was started. Both Nemotron models load in the desktop `llama-server` (build 12800). `llama.rn` support on the phone is not checked.
- Speed and RAM on the phone are not measured yet.

One short analysis per run goes below the table. It is not written yet.
