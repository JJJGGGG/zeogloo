---
name: agent-prompts
description: General guidelines for writing the agent's prompts (language, token budget, scope, wording, examples, evals).
paths:
  - "src/features/agent/**"
---

# Agent prompts

- **Decision:** Instructions in agent system prompts are written in English, in short imperative sentences.
  - **Why:** Small models follow English instructions most reliably.
- **Decision:** Each agent's system prompt stays within a token budget, checked by a test.
  - **Why:** The context also holds the answer, and a small model follows a short prompt better.
  - **Implications:** Wording is terse, and every sentence must change the model's behavior.
- **Decision:** Each agent has one job, and its prompt holds only what that job needs.
  - **Why:** Guidance for one job is easier to find and keep correct in one place.
- **Decision:** Instructions are concrete, stated once, and describe only what the code really does.
  - **Why:** Small models ignore vague instructions ("be as precise as possible"), get confused by repetition, and repeat false claims to the user.
- **Decision:** Examples show only correct behavior, never a wrong answer to avoid.
  - **Why:** Small models copy example text, so a wrong example gets copied too.
- **Decision (2026-12-31):** A prompt has 3 to 5 examples for each outcome, a little over being fine, each covering a different hard case, with at most one trivial one. (user)
  - **Why:** Examples that are all alike leave the difficult cases out, and the model has to generalize from them. (user)
- **Decision (2026-12-19, changed 2027-01-01):** Each example shows the user phrase, the answer and a short reason in English, written before the rest of the answer. (user)
  - **Why:** The reason lets the model handle new messages the same way instead of copying an example's values.
  - **Implications:**
    - Where the model decides something (the router), the reason says why, not the values again.
    - Where it copies values out (the expense agent), the reason names them, such as the amount and the item.
    - Examples vary in items and phrasings, so no single one gets copied.
- **Decision:** Every change to a prompt or grammar is checked with the agent eval before and after, and the Jest snapshot is updated deliberately.
  - **Why:** The snapshot only shows that the prompt changed; the eval shows whether the model got better.
  - **Implications:** Eval case sentences are never copied into prompts or descriptions, so the eval keeps measuring generalization.
- **Decision (2026-12-16):** Agent eval work is recorded in `docs/benchmarks/agent-benchmark/`, one numbered file per piece of work. (user)
  - **Why:** One file per piece of work keeps each baseline and its iterations together and in order.
  - **Implications:**
    - Each file starts with its baseline, then one entry per iteration with what changed (files, before and after), the command, the score by group and what moved.
    - Cases added later get their own baseline, apart from the cases the goal is measured on.
- **Decision (2027-01-01):** Agent model calls use no tools unless a tool is strictly necessary. (user)
  - **Why:** The model is small. (user)
- **Decision (2027-01-01):** Each agent model call's output is constrained with a grammar. (user)
  - **Why:** The model is small. (user)
