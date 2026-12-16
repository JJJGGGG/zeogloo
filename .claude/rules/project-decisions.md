---
name: project-decisions
description: Decisions that apply to the whole app (on-device processing, React Compiler, agent confirmation).
---

# Project decisions

- **Decision:** Speech recognition, the agent and data storage all run on the device, and the only network use is the one-time model download.
  - **Why:** The user's voice and financial data never leave the phone.
  - **Implications:**
    - No backend or network calls are added.
    - UI privacy copy states this truthfully (see `ui/privacy-ui.md`).
- **Decision:** The project uses React Compiler (`app.json` → `experiments.reactCompiler: true`) and its lint rules.
  - **Why:** It memoizes components automatically, so there's no manual `useMemo`/`useCallback` to maintain.
  - **Implications:** Code follows the compiler's patterns (see `react-compiler.md`).
- **Decision:** The agent never saves data; it stages a draft, and only the user's confirmation in `ConfirmationCard` saves it.
  - **Why:** Voice transcription and parsing can be wrong, so the user reviews every entry before it is saved.
  - **Implications:** Agent tools never call database writes directly.
- **Decision:** The agent builds one draft per expense, and the user corrects it only in `ConfirmationCard`; agent input is locked while a draft is open.
  - **Why:** It keeps the small model's job to one step, and editing fields in the card is more reliable than a spoken correction.
  - **Implications:**
    - The draft is never sent to the model, and the system prompt doesn't mention it.
    - The user picks the category and can change the date (today by default) in the card; the agent only fills the name and the amount.
- **Decision (2026-12-13):** Recording a spending by hand reuses the confirmation card, starting empty, with no separate form. (user)
  - **Why:** One form keeps the manual and voice paths validated the same way.
  - **Implications:**
    - The card lives in the movements feature (`MovementFormCard`), and the agent's `ConfirmationCard` wraps it.
    - It opens in a modal like the assistant's, the user's "full screen" choice; on iOS that presentation is a page sheet. (user)
    - Editing shows the amount even when amounts are masked, because the user opened that entry on purpose. (user)
- **Decision (2026-11-27):** The agent handles one message at a time, with nothing carried between messages; when the item or the amount is missing, it says so and asks the user to say the whole expense again, instead of asking over several turns.
  - **Why:** Multi-turn clarification was more than the small model could handle reliably, and one complete message keeps its job simple.
  - **Implications:** Multi-turn support is an optional, last-priority step in `docs/plans/agent-improvement-plan.md` (A6).
- **Decision (2026-12-12):** The agent runs Qwen3.5 2B with thinking off. (user)
  - **Why:** It passes 85% of the agent eval against 48% for Qwen2.5 1.5B, and Qwen2.5 3B scores about the same with a larger file.
  - **Implications:**
    - The user's target is 5 s per expense for the agent, Whisper not counted; it is not met yet (about 7 s on the test phone, and about 27 s for the first one after opening the app).
    - The file is a third-party quantization (`unsloth/Qwen3.5-2B-GGUF`), pinned as in `security.md`.
    - Installs that had the earlier model keep its file (about 1.1 GB); nothing deletes it.
    - Measures and the other candidates are in `docs/benchmarks/agent-benchmark.md`.
- **Decision (2026-12-13):** The record screen's history (messages and draft cards) is kept in memory while the app runs and is never saved to disk. (user)
  - **Why:** SCRUM-38 asks for a history that survives closing the record screen but not closing the app.
  - **Implications:**
    - Closing the app or restarting the phone clears it; this may change later.
    - A message still being processed when the screen closes finishes into the history, and an open card keeps its edits.
    - The history shows names and amounts as said or typed, even with amounts masked, and has no clear button.
    - It is display only: each message still starts with no context (see the one-message decision above).
