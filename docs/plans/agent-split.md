# Agent split: router, expense and other

Status: built on `feature/zeo-74-agent-accuracy` (ZEO-74). The router and expense agent run in the app; neither the whole chain in the eval nor the app on a phone has been run.

## Decided (user)

- Two model calls for now: a router that says whether a message is an expense, and an expense agent that only fills. This narrows the earlier three agents.
- A message that isn't an expense gets the fixed text "I can't help you with that", for now; the agent that writes a reply is left out.
- The expense agent answers by a grammar, not a forced tool call: the amount is a number from the message or empty, and the name is free text, for now.
- The router recognises requests about recorded data before the split.
- Phone speed is estimated, not measured, before building.
- Money put where it can't be taken back out (transport card, phone credit, gift card) is an expense.
- The router leans towards "expense", and no clear answer counts as one.
- The router prompt stays in English: Spanish scored about the same and was slower (`docs/benchmarks/agent-benchmark/02-router.md`).
- The summary feature does not go through the agent.
- A card for every message the expense agent gets is fine: catching non-expenses is the router's job.

## Pending

1. Run the whole chain in the agent eval (`npm run eval:agent`).
2. Test on the phone; a grammar has never run there.
3. Add the "requests about your data" test messages (proposed, not yet approved).
4. The user writes a fresh set of messages that never becomes prompt examples.

## Open

- When an income agent, a savings agent or others are added, each goes into `evals/single-agent.ts`, so it can be run on its own (user).
- Later: a Jev-style router, wanted for speed (ZEO-89).
- Where the local words (the bip) come from once there is a country setting.
- Other ways to get the name than free text with the "was it said?" check.
- Whether the agent that writes a reply to other messages comes back.
