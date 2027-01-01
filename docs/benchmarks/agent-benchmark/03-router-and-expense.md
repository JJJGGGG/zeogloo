# Router and expense agent together

The app's two calls, run by `npm run eval:agent` through the agent service: Qwen3.5 2B (`Qwen3.5-2B-Q4_K_M.gguf`), thinking off, grammars, no repetition penalties, 3 runs, 145 cases. The goal and how it is read are in `.claude/rules/agent/eval-method.md`.

## Baseline (`movements-2027-01-01T01-10-00-365Z.json`)

| Cases | Runs passed |
|---|---|
| expense (73) | 199 of 219 (90.9%) |
| none (68) | 199 of 204 (97.5%) |
| future (4) | 11 of 12 |
| total | 409 of 435 (94.0%) |

- **Time (desktop):** median 1.1 s per message.
- **Code:** `3bac834`.
- **Expense agent misses (15 runs):** the amount left empty, and in 10 of the 12 runs the name too, for money lost, stolen, given or "gone" (`large-number-02`, `lost-money`, `stolen-money`, `chile-cuidador`, 12 runs), and `scrambled-12` filled 699990 where the case expected no amount (3 runs).
- **Router misses (11 runs):** `stage-new-10`, `lost-keys`, `not-expense-06`, `chile-celular`, `scrambled-11`, `question`.
- **Case changed after this run:** `scrambled-12` now reads "Compré la tele a 699990, en oferta" and expects 699990 (user), so its result here doesn't compare with later runs.

## Iteration 1: the expense prompt covers money that is gone

- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user approved the wording):**
  - Instructions. Before: "The user reported an expense. Fill in how much they paid and what for.", "amount: the price they paid […] Leave it empty if there is no price […]", "name: what they bought or paid […]". After: "The user reported money that is gone. Fill in how much and what for.", "amount: the money they spent, gave, lost or had stolen […] Leave it empty if they don't say how much […]", "name: what it went on or who got it […]".
  - Examples: `'pagué la peluquería'` removed; added `'le regalé dos mil a un músico en la calle'` (`dos mil`, `Músico`) and `'se me cayeron cinco mil en la micro'` (`cinco mil`, empty name).
- **Reading the score:** `chile-cuidador` and `lost-money` share their frame with a new example.
- **Command:** `npm run eval:agent`; before is the baseline above, compared on shared cases.
- **Result** (`movements-2027-01-01T01-38-27-071Z.json`, run on `ed0ad25`): expense 199 to 208 of 219 (90.9% to 95.0%), none 199 of 204 and future 11 of 12 unchanged, total 409 to 418 of 435 (94.0% to 96.1%). No feature is ✓ yet.
- **Better:** `large-number-02`, `lost-money`, `stolen-money`, `chile-cuidador` (0 to 3 runs each). `scrambled-12` passes 3 of 3, but its sentence changed.
- **Worse:** `scrambled-02` (3 to 0, amount and name empty for an order placed by phone) and `scrambled-10` (3 to 0, "Tenía 20000 y compré una pizza" filled 20000).
- **Time (desktop):** median 1.4 s, against 1.1 s; the cause was not checked.

## Iteration 2: money they had, orders and lost things

- **Changed (`src/features/agent/model.ts`, user approved the wording):**
  - `EXPENSE_PROMPT`, amount: "the money they spent, gave, lost or had stolen, as written" is now "the money they spent, gave, lost or had stolen, or the price of what they ordered, as written"; "or the money they have left, doesn't count" is now "or money they had or have left, doesn't count".
  - `ROUTER_PROMPT`: added the `other` example `'se me perdió el paraguas'` (`lost a thing, not money`).
- **Reading the score:** `lost-keys` shares its frame with the new example, so passing it says little. The router change only moves routing and the expense changes only the fields, so a case's answers show which one moved it. The two expense changes aren't separated from each other: all three are in one run (Claude's proposal, approved by the user), against the one-variable rule.
- **Command:** `npm run eval:agent`; before is iteration 1, compared on shared cases.
- **Result** (`movements-2027-01-01T01-55-58-251Z.json`, run on `10a1a9a`): expense 208 to 210 of 219 (95.0% to 95.9%), none 199 to 202 of 204 (97.5% to 99.0%), future 11 of 12 unchanged, total 418 to 423 of 435 (96.1% to 97.2%).
- **Better:** `scrambled-02` and `lost-keys` (0 to 3 runs), `not-expense-06` (1 to 3), `chile-celular` (2 to 3).
- **Worse:** `scrambled-11` (2 to 0, filled the money left, 30000), `numbers-13` and `scrambled-none-11` (3 to 2, the router called them `expense`).
- **Not fixed:** `scrambled-10` still fills the money they had, so the "had or have left" clause didn't do its job.
- **Router:** 7 of 435 runs on the wrong route: `stage-new-10` (3), `scrambled-11`, `numbers-13`, `scrambled-none-11` and `question` (1 each).

## Iteration 3: an example for money they had

- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user approved the wording):** added the example `'salí con cinco mil y compré una linterna'` (amount empty, `Linterna`), 7 examples in all.
- **Reading the score:** `scrambled-10` and `scrambled-11` share their frame with the new example.
- **Command:** `npm run eval:agent`; before is iteration 2, compared on shared cases.
- **Result** (`movements-2027-01-01T02-10-29-367Z.json`, run on `50d6e49`): expense 210 to 207 of 219 (95.9% to 94.5%), none 202 of 204 and future 11 of 12 unchanged, total 423 to 420 of 435. `none` is ✓ (interval 96.8% to 99.7%); expense is ~ (91.1% to 96.7%).
- **Worse:** `chile-cuidador` (3 to 0, amount and name empty again).
- **Not fixed:** `scrambled-10` and `scrambled-11` fill the money had or left, 0 of 3 each.

## Iteration 4: a reason before the amount

- **Changed (`src/features/agent/model.ts`, user approved the wording and the grammar):**
  - `EXPENSE_PROMPT`: added "Answer with a reason of a few words, then the amount and the name." and a `Reason:` line to all 7 examples.
  - `expenseGrammar`: the answer starts with `Reason: ` and up to 120 characters, as the router's does; before, it started at `amount:`.
- **Command:** `npm run eval:agent -- --only stage-new-10,chile-cuidador,scrambled-10,scrambled-11,numbers-13,scrambled-none-11,question`, the failing cases only (user); a full run is still needed to see what else changed.
- **Result** (`movements-2027-01-01T02-51-20-175Z.json`, run on `60a0267`, 7 cases): expense 0 to 5 of 12 runs on the failing cases, none 4 of 6 and future 2 of 3 unchanged.
- **Better:** `scrambled-10` (0 to 3) and `scrambled-11` (0 to 2, the other run was routed to `other`).
- **Not fixed:** `chile-cuidador` gives the reason "gave money to someone" and still leaves the amount empty, once naming it "Músico" from an example; `stage-new-10` and the other three are router misses.

## Iteration 5: the músico reason says the money is gone

- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`):** the músico example's reason went from "gave money to someone" to "the money left them, they gave it to someone" (user's idea, Claude's English wording, approved by the user).
- **Reading the score:** `chile-cuidador` shares its frame with that example.
- **Command:** `npm run eval:agent -- --only chile-cuidador`; a full run is still needed to see what else changed.
- **Result** (`movements-2027-01-01T02-59-24-947Z.json`, run on `63caef2`): `chile-cuidador` still 0 of 3, amount and name empty, with the reason "money given to someone".

## Test: "mil" instead of "quinientos" (`movements-2027-01-01T03-34-28-511Z.json`)

- **Changed for the run only, not committed:** `chile-cuidador` read "Le di mil pesos al que cuida autos" and expected 1000, on `b4507c4`.
- **Result:** 1 of 3. The two failed runs left the amount empty and named it "Músico", from the prompt's example.
- **Reading (Claude's):** "quinientos" isn't the main cause, since "mil" mostly fails too; it may still add to it, which 3 runs can't show.

## Iteration 6: "le di" in the giving example

- **Why:** temporary sentences, not committed, showed the miss follows "le di": with the músico example's verb ("le regalé") the amount was filled (`movements-2027-01-01T03-37-20-041Z.json`), and "Le di 500 pesos a mi mamá" failed 3 of 3 (`movements-2027-01-01T03-38-59-638Z.json`).
- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user approved the wording):** "le regalé dos mil a un músico en la calle" is now "le di dos mil a un músico en la calle".
- **Reading the score:** `chile-cuidador` now shares its frame with that example.
- **Command:** `npm run eval:agent -- --only chile-cuidador,tmp-mama,tmp-regale` (the `tmp-` ones are temporary); a full run is still needed.
- **Result** (`movements-2027-01-01T03-41-34-836Z.json`, run on `51462df`): `chile-cuidador` 2 of 3 (from 0), `tmp-regale` 1 of 3, `tmp-mama` 0 of 3.

## Iteration 7: the reasons name the amount and the item

- **Why:** asked without the grammar, the model left the amount empty when its own reason was "money given to someone" and filled it when the reason was "money left them, they gave it to someone" (Claude's reading of 6 tries).
- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user's idea and approved wording):** each reason now names its sentence's amount and item or says there is none (the músico one went from "the money left them, they gave it to someone" to "gave dos mil to a músico"; the others are in the commit's diff), and "Answer with a reason of a few words" is now "Answer with a reason that says how much and what for".
- **Command:** `npm run eval:agent -- --only chile-cuidador,tmp-mama,tmp-regale` (the `tmp-` ones are temporary); a full run is still needed.
- **Result** (`movements-2027-01-01T03-48-36-820Z.json`, run on `4bc9850`): `chile-cuidador` 3 of 3 (from 2), `tmp-mama` 3 of 3 (from 0), `tmp-regale` 2 of 3 (from 1; the miss was the router's). The model still copies "Músico" as the name in 4 of these runs, which the said-name check empties.
- **Full run** (`movements-2027-01-01T04-00-54-801Z.json`, prompt of `4bc9850`): expense 186 of 219 (84.9%), none 202 of 204, future 11 of 12, total 399 of 435 (91.7%), median 1.5 s. Against the best run, iteration 2 (423 of 435, 1.3 s), ten expense cases got worse and none got better.
- **Worse:** `words-plain`, `large-number-03`, `missing-item-register`, `stress-stutter`, `stress-fillers`, `stress-expense-02` (3 to 0), `stress-zeros`, `chile-marraquetas` (3 to 1), `chile-bip-amount`, `scrambled-02` (3 to 2). Most empty the amount with a reason copied from an example ("no price said", "no amount or item said").

## Iteration 8: an "anota" example with an amount

- **Why:** in the full run on `47fa896`, "anota" sentences that say an amount came out empty, with the reason copied or paraphrased from the `'anótame un gasto'` example, "wants to record an expense, no amount or item said" (read in `evals/results/live.log` while the run was going).
- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user approved the wording):** "me compré un jarabe por seis mil" is now "anota seis mil del jarabe", with the same reason and fields.
- **Reading the score:** `words-plain` and `large-number-03` share their frame with the new sentence, so passing them says little.
- **Command:** `npm run eval:agent`; before is iteration 3's full run, `movements-2027-01-01T02-10-29-367Z.json`, and iteration 7's full run once recorded.
- **Result** (`movements-2027-01-01T04-02-41-790Z.json`, run on `e757715`, `--only words-plain,large-number-03,missing-amount-03,missing-amount-05,wish-to-record,stress-fillers,missing-item-register`): 19 of 21; `missing-item-register` 1 of 3, the rest 3 of 3.

## Iteration 9: reasons that only say what is there, with "went"

- **Why:** the model copied reasons that said something was missing ("no price said", "no amount or item said") onto sentences where nothing was, and left the amount empty.
- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user's idea and approved wording):** all seven reasons are now positive. Money leaving is "went to" or "went on", an extra number is "what they carried" or "how many", and the ones with no amount are "the sentence only says …" or "only asks …".
- **Command:** `npm run eval:agent`; before is iteration 2's full run, the best, and iteration 7's.
- **Result:** no full score, the run was left behind: "Registra un gasto de cuatro mil quinientos pesos en comida" copied the `'anótame un gasto'` reason and left both fields empty.

## Iteration 10: no "anótame un gasto" example

- **Why:** sentences that ask to record an expense and also say the amount took the `'anótame un gasto'` example's reason and left the fields empty.
- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user approved):** that example is removed, 6 left. The instructions still say to leave a field empty when nothing is said, and the router keeps its own example.
- **Reading the score:** `wish-to-record` shows whether a bare wish still comes out empty.
- **Command:** `npm run eval:agent`; before is iteration 2's full run, the best, and iteration 7's.
- **Result:** no full score; the run was stopped by the user.

## Iteration 11: every example gives an amount and a name

- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user's idea and approved wording):** six examples, all with both fields, three with two numbers. The reasons use the instructions' verbs ("spent", "gave", "lost"). Removed: `'salí con cinco mil y compré una linterna'`, `'compré dos cuadernos'` without a price. The músico name went from `Músico` to `Músico en la calle`, and the micro name from empty to `Caída en micro`.
- **Why no empty examples:** with no number in the message, the grammar only allows an empty amount.
- **Reading the score:** where the only number isn't a price (`scrambled-10`, `scrambled-11`, `compré dos cuadernos`-like sentences), no example shows an empty amount any more, and none shows an empty name (`missing-item`, `lost-money`, `stolen-money`, `wish-to-record` and the like). `quantity-vs-amount` and `scrambled-04` share a frame with the cuadernos and linterna examples, so passing them says little.
- **Command:** `npm run eval:agent`; before is iteration 2's full run, the best, and iteration 7's.
- **Result** (`movements-2027-01-01T04-35-25-812Z.json`, run on `a2bdcf9`): expense 208 of 219 (95.0%), none 202 of 204, future 11 of 12, total 421 of 435 (96.8%), median 1.4 s. The best run, iteration 2, had 423.
- **Against iteration 2:** one case worse, `quantity-vs-amount` (3 to 1, "Compré tres manzanas por mil quinientos" filled `tres`, with the reason "spent tres mil quinientos on manzanas"); none better. The easy cases broken in iteration 7 pass again.
- **Still failing:** `stage-new-10` (router), `scrambled-10` and `scrambled-11` (fill the money had or left), and in none `numbers-13`, `scrambled-none-11` and `question` (1 run or so each).

## Iteration 12: a count before a price that starts with "mil"

- **Why:** on "Compré tres manzanas por mil quinientos" the model filled `tres`, with the reason "spent tres mil quinientos on manzanas".
- **Changed (`EXPENSE_PROMPT` in `src/features/agent/model.ts`, user's idea and approved wording):** "compré dos cuadernos por cuatro mil" (`cuatro mil`, `Cuadernos`) is now "compré dos lápices por mil doscientos" (`mil doscientos`, `Lápices`), with the matching reason.
- **Reading the score:** `quantity-vs-amount` and `stage-new-08` share their frame with the new sentence, so passing them says little.
- **Command:** `npm run eval:agent`; before is iteration 11 (`movements-2027-01-01T04-35-25-812Z.json`).
- **Result** (`movements-2027-01-01T04-51-24-005Z.json`, run on `df3c533`): expense 208 to 210 of 219 (95.9%), none 202 of 204, future 11 of 12, total 423 of 435 (97.2%), median 1.4 s. It equals iteration 2, the best run before it; `quantity-vs-amount` went from 1 to 3 and nothing got worse.

## Iteration 13: a router example for "me salió"

- **Why:** the router read "Me salió ocho mil la once con mi mamá" as money received from a family member (`stage-new-10`, 0 of 3 in every run of this file).
- **Changed (`ROUTER_PROMPT` in `src/features/agent/model.ts`, user approved the wording):** added the `expense` example `'me salió tres mil el taxi con mi primo'` (`the taxi cost them that much`), 7 `expense` examples in all.
- **Reading the score:** `stage-new-10` shares its frame with the new example.
- **Command:** `npm run eval:agent`; before is iteration 12 (`movements-2027-01-01T04-51-24-005Z.json`).
- **Result** (router alone, `npx tsx evals/router.eval.ts`, `router-2027-01-01T15-29-45-315Z.json`): 429 of 435. `stage-new-10` passed 1 of 3 (0 before); 1 run each failed on `scrambled-02`, `scrambled-11` and `numbers-13`, and on `scrambled-none-11`. The router in iteration 12's full run had failed 7 runs against 6 here, so the difference is too small to count. The full eval has not been run with this example.

## Iteration 14: "the user" as the subject of every router reason

- **Why:** the router read "Me salió ocho mil la once con mi mamá" as money received from family; a reason that names the user as the one acting may keep the direction of the money clear.
- **Changed (the 14 reasons of `ROUTER_PROMPT`; the user's idea and approved wording):**
  - `bought something` → `the user bought something`
  - `it already cost them, so it was paid` → `the user already paid what it cost`
  - `the taxi cost them that much` → `the user paid that much for the taxi`
  - `part of their money stayed at a shop` → `the user left part of their money at a shop`
  - `gave money for something` → `the user gave money for something`
  - `the money can't be taken back out` → `the user can't take that money back out`
  - `asks to record one, details can come later` → `the user asks to record one, details can come later`
  - `may cost money later, none mentioned yet` → `the user may pay later, but hasn't yet`
  - `lost a thing, not money` → `the user lost a thing, not money`
  - `received it, paid nothing` → `the user received it and paid nothing`
  - `the number is a weight, not money` → `the user gives a weight, not money`
  - `a listed price, nothing paid` → `the user saw a price and paid nothing`
  - `money to keep, not spent` → `the user wants to keep money, not spend it`
  - `about a record, not new spending` → `the user asks about a record, not new spending`
- **Command:** `npx tsx evals/router.eval.ts`; before is `router-2027-01-01T15-29-45-315Z.json` (429 of 435).
- **Result** (`router-2027-01-01T16-08-46-490Z.json`): 429 to 431 of 435. `stage-new-10` passed 3 of 3 (1 before). Failed runs: `not-expense-06` 2 ("…which implies a purchase"), `numbers-13` 1 and `question` 1. The full eval has not been run with it.

## Iteration 15: the router without its extra instructions

- **Why:** in a five-sentence ablation (5 seeds each, a temporary script), dropping the extra instructions routed "Nos sacamos como dos mil fotos" and a vegetables sentence to `other` in all runs, while both "me salió" and "pedí" sentences stayed `expense`; one question about spending got worse (`expense` 2 of 5 against 1 with the full prompt).
- **Changed (`ROUTER_PROMPT` in `src/features/agent/model.ts`, user approved):**
  - Removed four `expense` instructions: a wish to record, what something cost in the past tense, no indirect spending, and money put where it can't be taken back out. `- The user spent, paid or lost money, or had money stolen or charged.` stays.
  - `other: every other message, including:` and its 8 items are now `other: every other message.`
  - The examples and their reasons are unchanged. The `TRANSPORT_CARD` constant, used only by a removed instruction, is gone.
- **Command:** `npx tsx evals/router.eval.ts`; before is iteration 14 (`router-2027-01-01T16-08-46-490Z.json`, 431 of 435).
- **Result** (`router-2027-01-01T17-08-22-018Z.json`): 431 to 432 of 435, median 990 ms (992 before). `not-expense-06` passed 3 of 3 (1 before) and `question` 3 of 3 (2 before). `scrambled-none-09` and `scrambled-none-11`, which dial a pizza number, went from 3 to 2 ("…providing a price for a service"), and `numbers-13` stayed at 2. Every request to record an expense, top-up and "may pay later" case passed. Kept. The full eval has not been run with it.

## Iteration 16: a step count instead of the weight example

- **Why:** the router read numbers that are not money as a price or a payment (a dialled number, a count of photos). A second opinion (Opus) advised against an instruction about implied spending and suggested this swap if anything was tried.
- **Changed (one `other` example of `ROUTER_PROMPT` in `src/features/agent/model.ts`, user approved):** `'la mesa pesa cuarenta kilos'` (`the user gives a weight, not money`) is now `'caminamos como seis mil pasos ayer'` (`the user counted steps, not money`).
- **Reading the score:** `numbers-13` ("…como dos mil fotos…") has the same form as the new example, so passing it says little.
- **Command:** `npx tsx evals/router.eval.ts`; before is iteration 15 (`router-2027-01-01T17-08-22-018Z.json`, 432 of 435). If it is not better, the prompt goes back to iteration 15's (user).
- **Result** (`router-2027-01-01T17-31-00-806Z.json`): 432 of 435, a tie, so reverted. Every expense run passed. `numbers-13`, `scrambled-none-09` and `scrambled-none-11` went from 2 to 3 of 3; `not-expense-06` fell from 3 to 1 ("the user bought vegetables but didn't specify the cost") and `question` from 3 to 2.

## Full run with the trimmed router

- **Command:** `npm run eval:agent`, with the router of iteration 15 and the expense prompt of iteration 12 (`movements-2027-01-01T17-47-39-059Z.json`, run on `28ccc6e`); before is iteration 12's full run (`movements-2027-01-01T04-51-24-005Z.json`, 423 of 435).
- **Result:** expense 210 to 213 of 219 (97.3%, interval bottom about 94.5%, one run short of the goal), none 202 to 201 of 204, future 11 to 12 of 12, total 426 of 435 (97.9%), the best so far; median 1.7 s (1.4 s before). `stage-new-10` passed 3 of 3. The only expense failures are `scrambled-10` and `scrambled-11`, which have no price.

## Baseline of the expense agent alone

- **Command:** `npm run eval:single -- --agent expense` (`single-expense-2027-01-01T15-53-54-267Z.json`), with the expense prompt of iteration 12.
- **Result:** 213 of 219 (97.3%), median 1.2 s, 20 runs with a name warning. The only failures are `scrambled-10` and `scrambled-11`, which have no price. `stage-new-10` ("Me salió ocho mil…") passes, so its miss in the full eval is the router's.

## Iteration 17: a field for the numbers that aren't the price (not kept)

- **Why:** on the two pizza messages with no price, the only number is money had or left, and the model fills it. The field gives it somewhere else to go (the user's idea; a fresh Claude chat suggested the same kind of slot).
- **Tried (`EXPENSE_PROMPT` and `expenseGrammar`, neither committed):**
  1. `other_numbers_mentioned` first, before the reason, with one instruction and a line in each example.
  2. The reason first, naming the other numbers, then `other_numbers`, `money_gone` (for `amount`) and `name`, with a seventh example that has two other numbers.
- **Command:** `npm run eval:single -- --agent expense`; before is the expense agent's baseline below (213 of 219, median 1.2 s).
- **Result:**
  1. `single-expense-2027-01-01T18-18-47-770Z.json`: 213 of 219, median 2.0 s. The field was filled in 134 runs, but the pizza cases listed the number there and still used it as the amount.
  2. `single-expense-2027-01-01T18-40-45-490Z.json`: 211 of 219, median 1.8 s. The pizza cases failed as before, and `stage-new-15` and `stage-new-17` failed 1 run each.

## Final baseline of the two-call agent

- **Version:** the router of iteration 15 and the expense prompt of iteration 12 (user: call it on the best iteration).
- **Result** (`movements-2027-01-01T17-47-39-059Z.json`): expense 213 of 219 (97.3%, 70% interval bottom about 94.5%), none 201 of 204 (bottom about 96%), future 12 of 12, total 426 of 435 (97.9%), median 1.7 s.
- **Against the goal:** `none` meets it and `expense` is one run short. All its failures are `scrambled-10` and `scrambled-11`, which have no price.
- **Accepted (user, 2027-01-01):** the baseline stands with `expense` one run short of the goal.

## Phone check (2027-01-01)

The user ran it on the test phone with the dev build and `EXPO_PUBLIC_DEV_ENABLE_LOG=answers`.

| Said | Result |
| --- | --- |
| "me gustaría registrar un gasto" | `expense`, amount and name empty |
| "pagué ocho mil por un almuerzo" (three times; Whisper once heard "Valle" for "Pagué") | `expense`, "ocho mil", "Almuerzo" |
| "me gustaría hacer un gasto por favor" (reported by the user) | `other` |

- **Time:** the two calls took 20.8 s, 33.0 s, 32.9 s and 33.6 s in the four logged messages, against a target of 5 s; Whisper took 13 to 14 s more.
- **Reuse:** in the two messages logged with llama.rn's timings, no call reused any prompt token, and reading the prompts was about 85% of the time. Speed is ZEO-46. (user)
- **Not measured:** memory.

