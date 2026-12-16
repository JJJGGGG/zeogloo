---
name: ui-components
description: Which shared UI and domain components to reuse instead of building new ones.
paths:
  - "src/app/**/*.tsx"
  - "src/components/**/*.tsx"
  - "src/features/*/components/**/*.tsx"
---

# UI components

- **Decision:** UI is built from the shared components in `src/components/ui/` and the domain components: `AppText`, `Button`, `IconButton`, `SegmentedControl`, `AmountInput`, `Screen`, `Card`, `Divider`, `InlineBanner`, `EmptyState`, `MoneyText`, `PrivacyBadge`, `MaskToggle`, `MovementList`, `VoiceButton`, `ConfirmationCard` and `MovementFormCard`.
  - **Why:** Reusing them keeps the design rules (tokens, accessibility, money display) in one place.
  - **Implications:**
    - When something is missing, one of these is extended instead of creating a parallel component.
    - `AppText` takes its style through the `variant` prop, because a `role` prop would clash with React Native's accessibility `role`.
