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

## Iteration 1: the descriptions in the system prompt, with examples

- **Changed:** the category descriptions moved from the tool to the system prompt (user), and examples of each category were added to them; the tool description only says it gives the category.
- **File and command:** `evals/router.ts`; `npx tsx evals/router.eval.ts --runs 3`. Before: a system prompt with only the instruction, and the descriptions on the tool.
- **Close to test cases, so a pass on these says little:** `scrambled-none-02` and `04`, `wish-to-record`, `lost-money`, `large-number-08` and `not-expense-08` share their frame with an example.
- **Result:** not run yet. Two changes at once, both at the user's request.
