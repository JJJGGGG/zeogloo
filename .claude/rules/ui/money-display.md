---
name: money-display
description: How amounts are rendered (MoneyText) and where money formatting lives.
paths:
  - "src/app/**/*.tsx"
  - "src/components/**/*.tsx"
  - "src/features/*/components/**/*.tsx"
  - "src/domain/money.ts"
---

# Money display

- **Decision:** Every amount is rendered through `MoneyText`, which shows a sign and a direction arrow when the amount has a direction, has a spoken label, uses tabular figures and hides the amount when `masked` is set (callers pass the mask setting).
  - **Why:** Amounts look and read the same everywhere.
  - **Implications:**
    - Raw numbers are never shown in the UI.
    - An amount being typed is shown by `AmountInput`, with the same sign, arrow and color.
    - Income and expense are told apart by sign and arrow, not only by color (see the WCAG decision in `accessibility.md`).
- **Decision:** A masked amount hides only the figure: the sign, direction arrow and color stay. (user)
  - **Why:** In a list that mixes income and expenses, plain dots would make them look the same.
  - **Implications:** With amounts hidden, anyone looking can tell income from expenses, but not how much.
- **Decision (2026-12-16):** On Balance, the Income and Spending totals show their sign and arrow, and other amounts, such as what is left, are plain `MoneyText` without a `direction`. (user)
  - **Why:** What is left is neither income nor expense.
  - **Implications:**
    - A plain amount has no arrow and no money color, and a minus only when it is negative, which masking keeps.
- **Decision:** Money formatting lives only in `src/domain/money.ts`.
  - **Why:** One formatter keeps the locale and currency rules consistent.
