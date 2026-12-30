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
- **Result** (`router-2026-12-30T21-00-37-130Z.json`): expense 100% to 97.7%, none 58.7% to 94.0% (95.3% without the close cases), future 25% to 25%. Median choice 2.1 s to 1.4 s. Two changes at once, both at the user's request.
- **New misses on expenses:** `chile-bip-amount` and `scrambled-09`.
- **Estimate of router then agent** (saved runs combined, not run together; agent of iteration 22): expense 97.7%, none 99.0%, against 100% and 93.9% for the agent alone.
