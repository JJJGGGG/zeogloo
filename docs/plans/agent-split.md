# Agent split: router, expense and other

Status: not started. Nothing in the app has changed; the router only exists in `evals/`.

## Decided (user)

- Three agents for now: a router that says which agent does the job, an expense agent with a forced tool call, and an agent that only answers other messages.
- The other agent's reply is written by the model, to be changed later if needed.
- The router recognises requests about recorded data before the split.
- The expense agent is reworked: today it decides and fills, and it only needs to fill.
- Phone speed is estimated, not measured, before building.
- Money put where it can't be taken back out (transport card, phone credit, gift card) is an expense.
- The router leans towards "expense".
- The summary feature does not go through the agent.
- A forced call always making a card is fine: catching non-expenses is the router's job.

## Pending

1. Run the router test with the newest prompt (`docs/benchmarks/agent-benchmark/02-router.md`).
2. Add the "requests about your data" test messages (proposed, not yet approved).
3. The user writes a fresh set of messages that never becomes prompt examples.
4. Move the router into the app; no clear answer counts as an expense.
5. Write the fill-only expense prompt (the user sees it first).
6. Add the other agent (the user sees its prompt first).
7. Run the whole chain in the agent eval.

## Open

- Later: a Jev-style router, wanted for speed (ZEO-89).
- Where the local words (the bip) come from once there is a country setting.
