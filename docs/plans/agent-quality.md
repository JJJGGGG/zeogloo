# Name and amount quality

Priority (user): a wrong or missing amount or name costs the most typing; a wrong type of movement is cheap to fix.

## Decided (user)

- Fix names: take the user's words when the model's name drifts. Shortening "televisión" to "tele", or to "once", is fine.

## Pending

1. Names: design and build (idea: the noun after "la", "un" or "en", and "almorcé" to "almuerzo").
2. Read "veinte y tres mil" from a message (Claude's note, not checked with the current reader).

## Open

- When the model's name is only a rewording, keep it or use the user's exact words?
- When no clear word is found, show the name empty or the model's guess?

## No longer apply (2026-12-31)

The expense agent answers by grammar (`agent-split.md`), so the retry for a wrong amount, thinking on that retry and a limit on the answer's length are gone.
