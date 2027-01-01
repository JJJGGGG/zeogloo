# Routing alone

Qwen3.5 2B was first forced to call `route` with `expense` or `other` (`evals/router.eval.ts`), thinking off, 3 runs, 145 cases. The bar is today's agent deciding whether to call a tool (iteration 22): 100% of expenses and 94% of `none`.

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

## Iteration 2: examples for the kinds that failed

- **Changed (`evals/router.ts`, user approved the wording):** two `expense` examples (a top-up, an order with no price) and eight `other` examples (price question, phone number, seen but not bought, lost object, received as a gift, question about data, delete, savings).
- **Reading the score:** these cases share their frame with a new example, so a gain on them partly shows it learned the pattern: `not-expense-03`, `scrambled-none-05` and `09`, `scrambled-09`, `question`, `delete-last` and `savings` (3 of the 4 `future` cases).
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 1 (`router-2026-12-30T21-00-37-130Z.json`).
- **Result** (`router-2026-12-30T21-21-41-134Z.json`): against iteration 1, expense 97.7% to 99.1%, none 94.0% to 97.5%, future 25% to 58.3%. Without the close cases: expense 99.5%, none 98.4%. Still missed on some runs: `chile-bip-amount`, `scrambled-09`, `not-expense-08`, `scrambled-none-06` and `09`, `delete-last`, `savings`.

## Iteration 3: a fuller definition of spending

- **Changed (`evals/router.ts`, user approved):** "expense: the user says money of theirs was paid or lost" became "expense: the user says they spent, paid or lost money, or had it stolen or charged", and "other" gained "If the user didn't spend or lose any money, it is other."
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 2 (`router-2026-12-30T21-21-41-134Z.json`: expense 99.1%, none 97.5%, future 58.3%).
- **Result** (`router-2026-12-31T15-42-54-095Z.json`): expense 98.6% (only `chile-bip-amount`, 0/3), none 99.0% (`lost-keys`, 1/3), future 58.3% (`question` 1/3, `delete-last` 0/3). The mixed-up-number cases all pass. Prompt examples share their frame with some cases, as noted in iteration 2.

## Iteration 4: top-ups, the other categories, and local words

Four changes in one run, at the user's request, so their effects can't be told apart.

- **Changed (`evals/router.ts`):**
  - "expense" gained "Putting money where it can't be taken back out, such as a transport card, phone credit or a gift card, is an expense."
  - "other": "including income, questions, and prices..." became "including income; saving money; planning a future purchase; setting up an expense that repeats; changing or deleting a record; questions; and prices...".
  - The example "le metí ocho mil de saldo a la tarjeta" gained "del metro".
  - A last line, in `CHILE_WORDS`: "In Chile, the bip is Santiago's transport card."
- **Why:** asked what the bip is, the model invented a kind of money. That this is why "Cargué mil pesos en la bip" failed is Claude's reading.
- **Close to the new wording, so a gain on them says little:** `chile-bip-amount`, `missing-amount-04`, `chile-celular`, `savings` and `delete-last`.
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 3 (`router-2026-12-31T15-42-54-095Z.json`: expense 98.6%, none 99.0%, future 58.3%).
- **Result** (`router-2026-12-31T16-28-53-437Z.json`): expense 98.6% to 100% (`chile-bip-amount` 3/3), none 99.0% to 93.0%, future 58.3% to 83.3% (`delete-last` 3/3). New misses in none: `small-talk-09` and `scrambled-none-09` (0/3), `not-expense-08`, `numbers-13`, `stress-none-03`, `scrambled-none-05` (1/3).

## Iteration 5: "other" as a catch-all

- **Changed (`evals/router.ts`, user approved):** "other: anything else, including..." became "other: everything that is not an expense, including...", and "If the user didn't spend or lose any money, it is other." was removed.
- **Reading the score:** the two edits run together, so their effects can't be told apart.
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 4 (`router-2026-12-31T16-28-53-437Z.json`: expense 100%, none 93.0%, future 83.3%).
- **Result** (`router-2026-12-31T17-34-12-161Z.json`): against iteration 4, expense 100% to 100%, none 93.0% to 93.0%, future 83.3% to 66.7%.

## Thinking on, hard cases only (`router-2026-12-31T19-52-22-779Z.json`)

Run by Claude at the user's request, with iteration 5's prompt: the 11 cases that changed between iterations 4 and 5 or still failed in 5, `npx tsx evals/router.eval.ts --thinking --only ...`, with the 1024-token budget.

- **Result:** 32 of 33 choices right. The miss: `stress-none-03` (1 of 3 runs), where it reasons that there is nothing to sort and the forced call picks `expense`.
- **Time (desktop):** 11.4 s per choice at the median, against about 1.4 s without thinking.
- No expense cases were run with thinking.

## Iteration 6: the call is required, and "other" is every other message

- **Changed (`evals/router.ts`, user approved; the instruction is their wording):** "You sort what the user said. Call route with the category. Do not answer the user." became "On each message, you must call the route tool and sort into which of the available categories the message must go. The categories are: expense / other." The two descriptions were reworded to match; "other" is "every other message, including greetings, noise, ...". Examples and the bip line are unchanged.
- **Why:** with thinking, the model once reasoned there was nothing to sort, and the forced call gave `expense`; "not an expense" in "other" could be read as "expense" (user), so it says "every other message".
- **Reading the score:** the edits run together, so their effects can't be told apart.
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 5 (`router-2026-12-31T17-34-12-161Z.json`: expense 100%, none 93.0%, future 66.7%).
- **Result** (`router-2026-12-31T20-32-50-519Z.json`): against iteration 5, expense 100% to 98.2% (`stage-new-17` and `chile-bip-amount` 1/3), none 93.0% to 95.0%, future 66.7% to 100%. Still failing in none: `lost-keys`, `numbers-13` and `scrambled-none-09` (0/3), `not-expense-06` (2/3).

## Iteration 7: no indirect spending

- **Changed (`evals/router.ts`, user approved):** "No indirect spending: don't assume a cost the user didn't mention." was added to the "expense" description.
- **Why:** with thinking on (run by Claude at the user's request, 5 seeds each), `numbers-13` chose `expense` once by imagining the cost of the photos, and `lost-keys` 4 times by reading the keys as stolen (3) or as a loss of transport money (1) (`router-2026-12-31T20-42-10-978Z.json`, `router-2026-12-31T20-44-16-888Z.json`).
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 6 (`router-2026-12-31T20-32-50-519Z.json`: expense 98.2%, none 95.0%, future 100%).
- **Result:** not run yet.

## Iteration 8: "stolen" and "charged" tied to money

- **Changed (`evals/router.ts`, user approved):** "spent, paid or lost money, had it stolen or charged" became "spent, paid or lost money, or had money stolen or charged".
- **Why:** with thinking on, `lost-keys` took the keys themselves as "stolen" in 3 of 5 runs (`router-2026-12-31T20-44-16-888Z.json`).
- **Reading the score:** iteration 7 was not run before this, so the two changes' effects can't be told apart.
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 6 (`router-2026-12-31T20-32-50-519Z.json`).
- **Result:** not run yet.

## Iteration 9: the indirect spending sentence, reworded

- **Changed (`evals/router.ts`, user approved):** "No indirect spending: don't assume a cost the user didn't mention." became "No indirect spending: if something happened that might make the user pay later, but they haven't spent or lost any money yet, choose other."
- **Why (user):** losing something like keys means buying some later, which is not an expense yet.
- **Reading the score:** iterations 7 and 8 were not run, and this sentence replaces 7's, so the run measures two changes against iteration 6 together: this one and iteration 8's.
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 6 (`router-2026-12-31T20-32-50-519Z.json`: expense 98.2%, none 95.0%, future 100%).
- **Result:** the full set was not run; the six failing cases are in iteration 10.

## Iteration 10: "mentioned" spending, on the six failing cases

- **Changed (`evals/router.ts`, user's wording):** "but they haven't spent or lost any money yet" became "but they haven't mentioned spending or losing any money".
- **Command (run by Claude at the user's request):** `npx tsx evals/router.eval.ts --runs 3 --only stage-new-17,chile-bip-amount,not-expense-06,lost-keys,numbers-13,scrambled-none-09` (the six that failed in iteration 6), once with iteration 9's sentence (`router-2026-12-31T20-50-26-646Z.json`) and once with this one (`router-2026-12-31T20-54-05-764Z.json`).
- **Result:** both gave the same choice on every run. The two expense cases passed 3/3 (1/3 each in iteration 6). In none, `lost-keys`, `numbers-13` and `scrambled-none-09` stayed at 0/3, and `not-expense-06` went from 2/3 to 1/3.
- The full set has not been run since iteration 6.

## Iteration 11: the example that broke the rule is removed

- **Changed (`evals/router.ts`, user):** the "expense" example 'pedí sushi por teléfono' was removed; it mentions no spending, against the indirect spending sentence, which stays.
- **Reading the score:** the full run against iteration 6 also measures iteration 8's wording and iteration 10's sentence, so their effects can't be told apart.
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 6 (`router-2026-12-31T20-32-50-519Z.json`), the last full run.
- **Result:** not run yet.

## Label change: "Llamé al 8001 y pedí una pizza" is not an expense

- **Changed (`evals/cases/movements.json`, user):** `scrambled-09` (expense) is now `scrambled-none-11` (none): no call, no draft.
- **Why:** ordering mentions no spending, and the indirect spending sentence is the rule (user).
- **Effect:** reports before this don't share this case, so comparisons leave it out; the full agent eval uses the same file.
- **Against iteration 6:** its expense and none percentages include this case as an expense, so compare on the shared cases.

## The six and four failing cases after iteration 11 (run by Claude at the user's request)

- **Thinking off, six cases** (`router-2026-12-31T21-07-01-270Z.json`): without the sushi example, `not-expense-06` and the 8001 question passed 3/3, `stage-new-17` and `chile-bip-amount` fell to 1/3, `lost-keys` and `numbers-13` stayed at 0/3.
- **Thinking on, the four still failing** (`router-2026-12-31T21-43-51-982Z.json`): `numbers-13` 3/3, the others 2/3 or 1/3. In the misses, the model likened the repair cost to the example of a book's price, took the top-up as saving, and counted lost keys as lost value.

## Iteration 12: a past cost is money spent

- **Changed (`evals/router.ts`, user approved):** "What something cost the user, told in the past tense, is money already spent, even if they don't say they paid." was added to the "expense" description.
- **Why (user):** "costó" says it already happened to them, unlike a listed price.
- **Observed (run by Claude):** with thinking on, the repair cost was likened to the example of a book's price.
- **Full run:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 6 (`router-2026-12-31T20-32-50-519Z.json`). It also measures the changes of iterations 8, 10 and 11, and `scrambled-09` was relabelled since, so compare on shared cases.
- **Result on the six failing cases** (`router-2026-12-31T21-56-58-559Z.json`, run by Claude): `stage-new-17` 1/3, `chile-bip-amount` 0/3, `lost-keys` 1/3, `numbers-13` 2/3, `not-expense-06` and `scrambled-none-09` 3/3. The full set has not been run.

## Iteration 13: the card's name inside the rule

- **Changed (`evals/router.ts`, user approved):** the closing line "In Chile, the bip is Santiago's transport card." was removed, and the rule now reads "such as a transport card (the bip)". The name is a variable, `TRANSPORT_CARD`, for a country setting.
- **Why (user):** linking the rule to the name in two places may be too much, and a rule per local word doesn't scale.
- **Command (run by Claude):** `npx tsx evals/router.eval.ts --runs 3 --only stage-new-17,lost-money,chile-bip-amount,not-expense-06,lost-keys,numbers-13,scrambled-none-09`; before is iteration 12's six-case run (`router-2026-12-31T21-56-58-559Z.json`).
- **Result** (`router-2026-12-31T22-36-17-923Z.json`): `chile-bip-amount` 1/3, `stage-new-17` 3/3, `lost-money` 3/3, `lost-keys` 0/3, `numbers-13` 1/3, `not-expense-06` and `scrambled-none-09` 3/3. The full set has not been run; the last full run is iteration 6's.
- **Thinking on, three cases, same prompt** (`router-2026-12-31T22-39-18-958Z.json`, run by Claude to show the user the reasonings): `chile-bip-amount` 3/3, `numbers-13` 2/3, `lost-keys` 1/3.

## Iteration 14: the same prompt laid out with lines and bullets

- **Changed (`evals/router.ts`, user):** the prompt got blank lines, one bullet per rule and one line per example. Same rules and order; "or asks to record" became "The user asks to record", and "Examples:" became "Examples of expense:" and "Examples of other:".
- **Why (user):** a paragraph hard for a person to read is likely hard for the model too.
- **Command (run by Claude on its own, not asked for):** `npx tsx evals/router.eval.ts --runs 3 --only stage-new-17,lost-money,chile-bip-amount,not-expense-06,lost-keys,numbers-13,scrambled-none-09`; before is iteration 13 (`router-2026-12-31T22-36-17-923Z.json`).
- **Result** (`router-2026-12-31T22-44-47-539Z.json`): `chile-bip-amount` 1/3 to 3/3, `scrambled-none-09` 3/3 to 0/3, `not-expense-06` 3/3 to 2/3, `numbers-13` 1/3 to 0/3; `stage-new-17` and `lost-money` 3/3, `lost-keys` 0/3. The full set has not been run.

## Iteration 15: fewer examples, on the hard cases, each with its reason

- **Changed (`evals/router.ts`, user approved):**
  - Examples went from 5 `expense` and 15 `other` to 6 and 6, spread over different hard cases, with one trivial expense.
  - Each example now reads `'phrase' → category (reason)`.
  - The "other" description became one bullet per kind; "requests" was dropped, "questions" became "questions about their money", and "anything else" was added.
- **Why (user):** the 3 to 5 examples rule was far exceeded, and examples that are all bought, spent or lost miss the difficult cases.
- **Reading the score:** the three changes run together, so their effects can't be told apart.
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 6 (`router-2026-12-31T20-32-50-519Z.json`), the last full run, so it also measures iterations 8 to 14. `scrambled-09` was relabelled since, so compare on shared cases.
- **Close to test cases, so a pass on these says little:** `scrambled-03`, `06` and `08` ("Tenía X y gasté Y"), `savings`, `delete-last`, `scrambled-none-04` and `chile-bip-amount`.
- **Still over the rule:** 6 examples per category, 12 on the tool, against 3 to 5.
- **Result** (`router-2026-12-31T23-14-58-216Z.json`, run by the user), on the cases shared with iteration 6: expense 98.2% to 100%, none 95.0% to 75.6%, future 100% to 50.0%. Median choice 1.5 s. Every miss is a message that is not an expense: chatter and noise, numbers or prices with no payment, things not bought, delete and income.
- **Reading of the misses (Claude's):** most of those kinds lost their example in this iteration; `delete-last` fails although it kept one.


## Iteration 16: a short reason, then the category, by grammar

- **Changed:** `--answer reason` (`evals/router.ts`): a GBNF grammar in place of the `route` call, the first line of the prompt and the shape of the examples (user approved). The rules and examples are iteration 15's.
- **Command and before:** `npx tsx evals/router.eval.ts --answer reason --runs 3`, run by the user; before is iteration 15 (`router-2026-12-31T23-14-58-216Z.json`).
- **Result** (`router-2026-12-31T23-27-16-589Z.json`): expense 100% to 97.7%, none 75.6% to 95.1% (68 cases, `scrambled-11` included), future 50.0% to 83.3%. Median choice 1.5 s to 1.1 s.
- **Observed:** 36 of 435 reasons reach the 80-character cap, and 69 name a category inside the reason. In several misses the reason argues for `other` and the category says `expense`.
- **`--answer word`:** not run yet.

## Iteration 17: no repetition penalties

- **Changed (`evals/router.ts` and `router.eval.ts`, user):** the router runs with `repeat_penalty` 1 and `frequency_penalty` and `presence_penalty` 0 (before 1.05, 0.25 and 0.2), in every answer format. The agent and the app keep theirs.
- **Why (Claude's reading, not confirmed):** the penalties count the prompt's last 64 tokens, where `Category: other` appears, so `other` was marked down as the category was picked. Iteration 16 had reasons that argued for `other` and ended in `expense`.
- **Command and before:** `npx tsx evals/router.eval.ts --answer reason --runs 3`; before is iteration 16 (`router-2026-12-31T23-27-16-589Z.json`: expense 97.7%, none 95.1%, future 83.3%, 1.1 s).
- **Seven cases only** (`router-2026-12-31T23-36-15-244Z.json`, run by Claude at the user's request): the seven of iteration 16 whose reason argued for `other` but ended in `expense` went from 13 of 21 runs right to 20 of 21. The miss, `numbers-13`, has a reason cut at the 80-character cap. The full set has not been run, and no expense case.
- **Full run** (`router-2026-12-31T23-49-06-536Z.json`, run by the user): against iteration 16, expense 97.7% to 97.7%, none 95.1% to 97.1%, future 83.3% to 91.7%, median choice 1.1 s to 0.8 s. Still missed on some runs: `large-number-08`, `stage-new-10` and `scrambled-11` (expense), `not-expense-06`, `lost-keys`, `numbers-13` and `question`.

## Iteration 18: a reason of up to 120 characters

- **Changed (`evals/router.ts`, user):** the grammar's reason cap went from 80 to 120 characters.
- **Why:** reasons cut at the cap ended mid-sentence before the category, as in `numbers-13`.
- **Command and before:** `npx tsx evals/router.eval.ts --answer reason --runs 3`; before is iteration 17 (`router-2026-12-31T23-49-06-536Z.json`: expense 97.7%, none 97.1%, future 91.7%, 0.8 s).
- **Result:** not run yet.

## Iteration 19: the prompt in Spanish

- **Changed (`evals/router.ts`, user, who reworded it line by line):** the whole prompt, the categories (`gasto` / `otro`, Claude's choice of words, shown before applying) and the grammar's `Razón:` and `Categoría:`. The `tool` answer format was removed (Claude's choice), and with it `--thinking`; `reason` is now the default.
- **Why (user):** "Pasé a la feria" was read as planning a trip, which may be the English prompt. English was chosen because tool calls failed with Spanish, and a grammar needs no tool call.
- **Command and before:** `npx tsx evals/router.eval.ts --runs 3`; before is iteration 17 (`router-2026-12-31T23-49-06-536Z.json`: expense 97.7%, none 97.1%, future 91.7%, 0.8 s). Iteration 18 has no full run, so this also measures the 120-character cap.
- **Result** (`router-2027-01-01T00-28-30-039Z.json`, run by the user): expense 97.7% to 95.9%, none 97.1% to 98.5%, future 91.7% to 100%, median choice 0.8 s to 1.9 s. Still missed on some runs: `stage-new-10`, `stage-new-17`, `chile-cuidador` and `chile-celular` (expense), `not-expense-06`, `scrambled-none-05` and `11`. `lost-keys`, `numbers-13` and `question` now pass. The reasons run much longer than the examples'.

## Back to English

- **Decision (user):** the router keeps the English prompt, because speed matters: Spanish took a median of 1.9 s against 0.8 s, for about the same share of right choices overall.
- **State (`evals/`):** as before iteration 19, so the `tool` answer format is back and the reason cap stays at 120 characters. No full run has measured the English prompt with that cap.
