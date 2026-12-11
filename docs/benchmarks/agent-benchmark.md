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

| Date | Model | Feature | Change | Score | Time per turn (median) | Report |
|---|---|---|---|---|---|---|
| — | NVIDIA Nemotron 3.5 Bolt E4B (`nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-4GB`, `Nemotron-3.5-Bolt-E4B-Q4_K_M.gguf`, 6.18 GB) | Add an expense | — | not tested | not tested | — |
| — | NVIDIA Nemotron 3 Nano 4B (`nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF`, `NVIDIA-Nemotron3-Nano-4B-Q4_K_M.gguf`, 2.84 GB) | Add an expense | — | not tested | not tested | — |

The two Nemotron rows are candidates added on 2026-12-11, not run yet. Before running them, check that the desktop `llama-server` loads their GGUFs (a newer build may be needed) and that `llama.rn` on the phone supports them.

One short analysis per run goes below the table.
