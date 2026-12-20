---
name: agent-tool-descriptions
description: General guidelines for writing agent tool descriptions, parameter descriptions and examples (phrase → args (reason)).
paths:
  - "src/features/agent/**"
---

# Agent tool descriptions

- **Decision:** Each tool description covers, tersely and in this order: purpose (including side effects), when it must be called and when not (naming the other tools), outputs (including the error and empty cases), limitations, and examples.
  - **Why:** A small model picks tools and arguments only from these descriptions, and it needs to know what a tool can't do.
  - **Implications:** Inputs are described in the parameter descriptions, not repeated in the tool description.
- **Decision (2026-12-19):** Each example shows the user phrase, what the tool receives (or that it isn't called) and a short reasoning for why the tool is or isn't called (`'phrase' → {args} (reasoning)`): 3–5 examples for a tool with parameters, 1–2 for a tool without parameters (`user: 'phrase' → {} (reasoning)`). (user)
  - **Why:** Seeing the exact arguments for real phrasings teaches the conversion better than prose, and the reasoning behind choosing to call lets the model apply the same reasoning to new messages instead of copying the example's values.
  - **Implications:**
    - A phrase with no `→ {args}` and no speaker reads as text to say, and the model may reply with it instead of calling the tool; an example where the tool isn't called says so (`→ no call`).
    - The reasoning is an instruction, so it's written in English, in a few words, and states why the call is or isn't made, not the values again.
    - Examples are varied (items, number formats, phrasings), so no single one gets copied.
- **Decision:** A parameter description is short: the format or unit plus one example value. Enum values are not repeated in the text.
  - **Why:** It keeps the schema small. The enum is already in the schema.
