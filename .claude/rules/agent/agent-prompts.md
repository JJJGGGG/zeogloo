---
name: agent-prompts
description: General guidelines for writing agent system prompts (language, token budget, scope, wording, examples, evals).
paths:
  - "src/features/agent/**"
---

# Agent prompts

- **Decision:** Instructions in agent system prompts and tool descriptions are written in English, in short imperative sentences.
  - **Why:** Small models follow English instructions most reliably.
- **Decision:** The system prompt plus the tool schemas stay within a token budget, checked by a test.
  - **Why:** The context also holds the thinking and the answer, and a small model follows a short prompt better.
  - **Implications:** Wording is terse, and every sentence must change the model's behavior.
- **Decision:** The system prompt holds only behavior shared by all tools; guidance for a single tool lives in that tool's description.
  - **Why:** Guidance for a single tool is easier to find and keep correct in that tool's description.
- **Decision:** Instructions are concrete, stated once, and describe only what the code really does.
  - **Why:** Small models ignore vague instructions ("be as precise as possible"), get confused by repetition, and repeat false claims to the user.
- **Decision:** Examples show only correct behavior, never a wrong answer to avoid.
  - **Why:** Small models copy example text, so a wrong example gets copied too.
- **Decision:** Every change to a prompt or tool description is checked with the agent eval before and after, and the Jest snapshot is updated deliberately.
  - **Why:** The snapshot only shows that the prompt changed; the eval shows whether the model got better.
  - **Implications:** Eval case sentences are never copied into prompts or descriptions, so the eval keeps measuring generalization.
- **Decision (2026-12-16):** Agent eval work is recorded in `docs/benchmarks/agent-benchmark/`, one numbered file per piece of work. (user)
  - **Why:** One file per piece of work keeps each baseline and its iterations together and in order.
  - **Implications:**
    - Each file starts with its baseline, then one entry per iteration with what changed (files, before and after), the command, the score by group and what moved.
    - Cases added later get their own baseline, apart from the cases the goal is measured on.
