# Routing alone

Qwen3.5 2B is forced to call `route` with `expense` or `other` (`evals/router.eval.ts`), thinking off, 3 runs, 145 cases. The bar is today's agent deciding whether to call a tool (iteration 22): 100% of expenses and 94% of `none`.

## Baseline: no examples (`router-2026-12-30T20-31-04-290Z.json`)

| Cases | Right choice |
|---|---|
| expense (74) | 100% |
| none (67) | 58.7% |
| future (4) | 25% |

- **Result:** it answers `expense` to almost everything that mentions a thing, money or a number.
- **Time (desktop):** 2.1 s per choice, about the same as a whole agent run (2.2 s).
