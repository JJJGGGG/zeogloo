# Agent speed

Today: about 7 s per expense on the test phone, about 27 s for the first one after opening. The user calls the 5 s target optimistic. With a router, Claude estimates 9 to 12 s for an expense.

## Pending

1. Log on the phone the time spent reading, writing and how much was reused.
2. Save each agent's prompt state on the phone during setup, and load it before each call (user asked for it, in preparation).
3. Compare the first and a later message before and after.

## Open

- Whether this Qwen can continue from a saved state. If not, parallel slots are the other option.
- Showing the transcribed words at once and the card when ready (Claude's idea).
