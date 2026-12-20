---
name: eval-method
description: How the agent eval set is built, read and compared (cases, goal, confidence interval, what to run after a change).
paths:
  - "evals/**"
  - "src/features/agent/**"
  - "docs/benchmarks/agent-benchmark/**"
---

# Eval method

- **Decision (2026-12-19):** Every feature the agent handles has eval cases in both directions: some it must act on and some it must not, including negatives for the other features. (user)
  - **Why:** A set with only positives can't tell an agent that always acts from one that works.
  - **Implications:**
    - Each case belongs to one feature and one category (`feature` and `category` fields).
    - A new feature brings its own cases, and the other features' cases are its negatives.
- **Decision (2026-12-19):** Cases for features the agent doesn't handle yet (income, savings, delete, questions about the data) are in the feature `future`, category `other-feature`, outside the `none` row and the goal. (user)
  - **Why:** They are "don't act" cases only until each feature is built, so they must not count toward the proof that the agent doesn't act when it shouldn't.
  - **Implications:**
    - When a feature is built, its cases leave `future` for their own feature, with the expected result changed.
    - `none` holds only what the agent should never act on: small talk, off-topic questions, numbers that aren't spending and noise.
    - The `future` row is shown with its mark like the others and its cases count in `TOTAL`, but it is not part of the goal: it only checks that the model doesn't err on those messages, and it is removed as the features are built. The goal is read from the other features.
- **Decision (2026-12-19):** After every change to a prompt, a tool description or the sampling, the user runs `eval:agent` and compares it with the previous report on the same cases, and the regressions are read case by case before the change is accepted. (user)
  - **Why:** A total can rise while a category falls, and only the cases both reports share make the comparison fair.
  - **Implications:**
    - `compare:agent` compares two reports on their shared cases only, and lists the improved and the regressed cases.
    - Claude never runs `eval:*` scripts (`CLAUDE.md`); the user runs them and pastes the result. `compare:agent` runs no model.
    - A difference inside the confidence interval is not taken as an improvement. (Claude's addition)
- **Decision (2026-12-19):** Each iteration changes one variable. (user)
  - **Why:** Two changes in one run can't be told apart.
  - **Implications:** Each iteration is recorded as `agent-prompts.md` says (`docs/benchmarks/agent-benchmark/`).
- **Decision (2026-12-19, relaxed the same day):** Eval examples are as real as possible, not strictly real, and no made-up garbled Whisper transcripts. When there are not enough real ones, the user and Claude write more together from a situation, in sentences the user would say. (user)
  - **Why:** An invented input measures the writer's guess of the problems, not the agent's, so the set stays close to real use; but real cases alone could not fill the rows the goal needs, and a strict rule would block that. The wording is deliberately loose. (user)
  - **Implications:**
    - Whisper's own errors are improved on its side, so the set doesn't try to simulate them.
    - The expected result of a written case is still agreed before the model runs on it.
- **Decision (2026-12-19):** The set must represent the agent's problems; where a row doesn't have enough distinct problems, similar real cases are repeated. (user)
  - **Why:** More cases narrow the confidence interval, and asking for a new kind of problem in every case would make the goal unreachable.
  - **Implications:** The repeated cases are as real as the rest of the set.
- **Decision (2026-12-19):** The expected result of a case is written before the model runs on it. (user)
  - **Why:** The label must not copy the model's mistakes.
- **Decision (2026-12-19):** A real failure becomes a case and stays in the set after it is fixed; a case's label can be changed later if it was wrong. (user)
  - **Why:** Cases from real failures keep the set close to real use, and a fixed failure that returns is a regression.
  - **Implications:** Changing a case's input or expected result makes it not comparable with older reports (`compare:agent` leaves it out).
- **Decision (2026-12-19, changed 2026-12-19):** The goal is 95% accuracy for each feature, read through a confidence interval whose level is 70% for now; the table still lists each category as detail, but a category row does not decide the goal. (user)
  - **Why:** Accuracy alone ignores how many cases are behind it; the interval tells a proven row from a proven miss and from an undecided one. 70% is low confidence, and the user will raise it if there is budget. One row per feature is simpler to read than one per category. (user)
  - **Implications:**
    - Accuracy is the share of runs that did what the case expected, amount included. Precision and recall are not used.
    - `none`, the cases where the agent must not act, counts as a feature. (user)
    - A row is ✓ if its interval is entirely above 95%, ✗ if it is entirely below, and ~ if 95% is inside it.
    - The interval is Wilson's over cases, not runs, because the 3 runs of a case are not independent; its level is one constant.
    - A ✓ needs spotless cases: 21 at 70% (14 at 60%, 32 at 80%, 52 at 90%, 73 at 95%); with one failure, about 53 at 70%.
    - A feature with few cases stays ~ until more cases are added; a category with few cases no longer holds the goal back.
- **Decision (2026-12-19):** `evals/cases/movements.json` is ordered by feature, then by category, in the order of `FEATURES` in `evals/movements-agent.eval.ts`; a new case goes at the end of its category. (user)
  - **Why:** The run prints cases, and the table lists features and categories, in file order, so an unordered file gives an unordered report.
  - **Implications:** A new category goes into `FEATURES` and the file in the same place.
- **Decision (2026-12-19):** A run is graded on the model's final tool call: a rejected call that the model then fixes passes, and any call after the one that staged a draft fails the run. (user)
  - **Why:** A fixed call ends in the right draft for the user, while a second draft after the first is a wrong result.
  - **Implications:** The arguments checks (`amountSent`, `noAmountSent`) read the last call, and the name warning too.

## Open items

- Grading the final state instead of the process is kept in case the agent moves to several turns; today it has one.
