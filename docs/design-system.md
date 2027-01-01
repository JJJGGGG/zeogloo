# Design system

The app's visual language: tokens, the shared components and the domain elements built on them. The pre-redesign audit and the migration plan are kept as history in `docs/design-system/legacy/audit.md`.

**Direction:** Secure Console (cool slate neutrals, softly raised cards, strong hierarchy).
- **Primary color:** electric green #2EE86F, with black (#111827) text and icons on it.
- **Spacing:** 4pt base grid.
- **Radius:** Soft (8/12/16).

**Styling approach:** `StyleSheet.create` with tokens from `@/theme`, plus react-native-paper (MD3) themed from the same tokens. No other styling library. Light mode only: `app.json` sets `userInterfaceStyle: "light"` until a dark scheme exists. Rules for using tokens are in `.claude/rules/ui/design-tokens.md`.

When an Expo API fails, read the Expo v57 docs (see `.claude/rules/expo.md`).

---

## 1. Where it lives

| What | Where |
|---|---|
| Scales (space, radius, type, elevation, `minTouchTarget`, `compactMaxFontScale`) | `src/theme/tokens.ts` |
| Color roles, keyed by scheme | `src/theme/colors.ts` |
| `color` (active scheme) and `useTokens()` | `src/theme/index.ts` |
| Paper (MD3) and navigation themes | `src/theme/paper-theme.ts`, `src/theme/navigation-theme.ts` |
| Shared, domain-free components | `src/components/ui/` |
| Money and date formatting | `src/domain/money.ts`, `src/domain/dates.ts` (locales in `src/domain/language.ts`) |
| Domain components | `src/features/movements/components/`, `src/features/agent/components/` |

---

## 2. Tokens

**Where they live:**
- `src/theme/tokens.ts` holds the scales.
- `src/theme/colors.ts` holds color roles keyed by scheme (`light` now, and `dark` can be added later with the same role names).
- `src/theme/paper-theme.ts` and `src/theme/navigation-theme.ts` map the tokens onto Paper (MD3) and the React Navigation headers and drawer.
- A `useTokens()` hook returns the active scheme's roles. It always returns light for now.

### 2.1 Color: light values (primary = electric green)

| Role | Value | Use |
|---|---|---|
| color.background.canvas | #F4F6F8 | Screen background |
| color.surface.default | #FFFFFF | Cards, sheets, rows, headers |
| color.surface.muted | #EEF1F4 | Chips, input fills, disabled fills |
| color.surface.inverse | #111827 | Snackbar, ring around icon-only accent controls |
| color.text.primary | #111827 | Body text and titles |
| color.text.secondary | #4B5563 | Supporting text, labels |
| color.text.tertiary | #5F6673 | Captions, timestamps, placeholders |
| color.text.onAccent | #111827 | Text and icons on the green fill |
| color.text.onInverse | #FFFFFF | Text on the inverse surface |
| color.text.accent | #127A3E | Links and selected text (never use the bright green as text) |
| color.action.primary | #2EE86F | Primary button, voice button, listening halo |
| color.action.primaryPressed | #1FC060 | Pressed state |
| color.border.subtle | #D5DAE0 | Dividers, card hairlines (decorative only) |
| color.border.strong | #7D8794 | Input outlines, unselected control borders (≥3:1) |
| color.border.emphasis | #111827 | Ring of the floating button |
| color.money.income | #127A3E | Income amounts |
| color.money.expense | #B42318 | Expense amounts |
| color.money.incomeSurface | #E7F9EE | Behind the selected Ingreso segment |
| color.money.expenseSurface | #FDECEA | Behind the selected Gasto segment |
| color.status.danger | #B42318 / surface #FDECEA | Errors |
| color.status.success | #127A3E / surface #E7F9EE | Saved state |
| color.status.warning | #8A5A00 / surface #FFF4E0 | Missing or ambiguous parsed field |
| color.scrim | #111827 at 40% | Modal and drawer backdrop |

**Rules for electric green:**
- **Use it sparingly:** at most one green element per screen, to keep the screen calm.
- **No green text or thin lines:** the green on white is only 1.63:1, so it is never used for text or thin lines.
- **Green controls without text inside:** these are the voice button and the agent launcher's circle. They get a 2pt `surface.inverse` ring so their boundary reaches 3:1 (WCAG 1.4.11).


### 2.2 Typography: system fonts (SF Pro / Roboto), no fontFamily set

| Role | Size / line height | Weight (iOS / Android) | Notes |
|---|---|---|---|
| type.display | 32 / 40 | 600 / 700 | Hero amount in the confirmation card; tabular numbers |
| type.title | 22 / 28 | 600 / 700 | Screen titles (headers) |
| type.heading | 17 / 22 | 600 / 700 | Card titles, section headers |
| type.body | 16 / 22 | 400 / 400 | Default text, chat bubbles |
| type.bodyStrong | 16 / 22 | 600 / 500 | Row names, emphasized values |
| type.amount | 16 / 22 | 600 / 500 | Inline amounts; `fontVariant: tabular-nums` |
| type.label | 14 / 20 | 500 / 500 | Buttons, chips, field labels |
| type.caption | 12 / 16 | 400 / 400 | Dates, hints, badges |

On Android, Roboto lacks 600, so those roles fall back to 700 or 500 as listed. Every role scales with the system font size. Only badges, tab and chip labels get `maxFontSizeMultiplier` 1.4.

### 2.3 Spacing (4pt base)

| Token | Value |
|---|---|
| space.1 | 4 |
| space.2 | 8 |
| space.3 | 12 |
| space.4 | 16 |
| space.6 | 24 |
| space.8 | 32 |

How the steps are used:
- **Screen gutter:** space.4.
- **Card padding:** space.4.
- **Row vertical padding:** space.3.
- **Gap between cards:** space.3.
- **Gap between screen sections:** space.6.

### 2.4 Radius (Soft)

| Token | Value | Use |
|---|---|---|
| radius.sm | 8 | Inputs, chips, small buttons |
| radius.md | 12 | Cards, bubbles, menus, buttons |
| radius.lg | 16 | Sheets, modal tops, confirmation card, floating button |
| radius.full | 999 | Voice button, launcher, badges |

### 2.5 Elevation (Secure Console uses soft raise)

| Token | iOS shadow (color #111827) | Android elevation | Use |
|---|---|---|---|
| elevation.0 | none | 0 | Rows, flat surfaces (keep the hairline border) |
| elevation.1 | y 1, radius 3, opacity 0.08 | 1 | Cards |
| elevation.2 | y 4, radius 12, opacity 0.12 | 4 | Confirmation card, menus, launcher, floating button |

Shadow rendering differs between the platforms:
- **Android tint:** Android draws its own shadow tint, so cards also keep a `border.subtle` hairline. This keeps their edges consistent on both platforms.
- **Shadowed views:** on iOS, a view with a shadow needs a solid background.

---

## 3. Domain elements

### Money semantics
- **MoneyText:** every amount renders through `MoneyText`, which uses `formatMoney` (`src/domain/money.ts`, Intl.NumberFormat).
  - Without a `direction`, for an amount that is neither income nor expense (what is left of a period), it has no arrow and no money color, and shows a minus only when negative.
  - The caller passes `language` (from `useLanguageSetting()`), which picks the locale.
  - Currency is CLP with 0 decimals: movement amounts are positive whole pesos (`parseAmount` in `src/domain/money.ts`), and the movement's `type` gives the direction.
- **Direction is never shown by color alone:**

  | Direction | Sign | Icon | Color | Spoken label |
  |---|---|---|---|---|
  | Expense | "−" (true minus) | arrow-down-right | `money.expense` | "Gasto de 12.500 pesos" |
  | Income | "+" | arrow-up-left | `money.income` | "Ingreso de …" |

- **Number layout:** numbers always use tabular figures and are right-aligned in lists.

### Agent states (in `VoiceAgentScreen` and `VoiceButton`)

| State | Visual treatment |
|---|---|
| Idle | A wide green voice button with a mic icon and no text in or under it. The line above it reads "Mantén para hablar", and is not announced. A grey line with a clock icon under the header says the history ends with the app. |
| Listening (recording, then Whisper transcription) | The button keeps the green fill and adds a fading halo and a stop icon. The status line reads "Escuchando… suelta para enviar" with an elapsed timer, then "Transcribiendo en el dispositivo". With reduced motion, the halo is static. |
| Processing (Qwen) | The button is disabled (muted fill, spinner). The status line reads "Interpretando…". The streamed partial answer shows as a dimmed assistant bubble. |
| Error | An inline banner sits above the button with `status.danger` colors, an alert icon, a plain message and a "Reintentar" action that resets to idle. |
| Locked (a draft is open) | The button is disabled with a mic-off icon until the draft is saved or discarded, and the line above it reads "Guarda o descarta el gasto primero". |

Each state change is announced to screen readers (live region or announce).

### Privacy cues
- **PrivacyBadge:** a compact badge with a shield-lock icon and "En tu dispositivo". It appears in the right side of the drawer header and in the agent modal header.
  - Tapping it opens a short Paper Dialog: "Tu voz y tus datos se procesan en este teléfono. Sin cuenta, sin nube. Solo se usa internet para descargar los modelos una vez."
  - The badge stays truthful about the one-time model download.
- **MaskToggle:** an eye/eye-off icon button next to the badge.
  - When on, MoneyText shows "••••" in place of the figure and keeps the direction icon, sign and color, so income and expenses can still be told apart. The spoken label is "Gasto, monto oculto" or "Ingreso, monto oculto".
  - The setting persists in kv-store (`src/utils/settings/mask-setting.ts`, exposed by `useMaskSetting()` in `src/hooks/use-mask-setting.tsx`). The default is off.

### Confirmation flow
1. **Draft instead of insert:** when the agent reads an expense, the app stages a **draft** instead of inserting it. The chat shows a `ConfirmationCard` (elevation.2, radius.lg) titled "Revisa antes de guardar".
2. **Card contents:**
   - The amount in type.display, never masked (the user is reviewing what they just dictated).
   - Name, category chip and a formatted date as rows that can each be edited.
3. **Correcting fields:**
   - Tapping the amount or the name turns only that field into its input, where it is; the rest of the card stays. The name keeps its row and label.
   - Leaving a field closes it again, unless it holds something that couldn't be saved; a tap on a chip, the date or the card's background leaves it.
   - The amount is typed in `AmountInput`; the name in a `TextInput` inside its labelled row; the category is a `CategoryChip` group with `CATEGORIES` of the movement's type; the date opens a picker.
   - Errors from `parseNewMovement` and `editedValues` show under the field they belong to, in `status.danger`, and take space only when there is one.
   - Corrections happen only in the card: voice input is locked while the draft is open.
4. **Actions:**
   - "Guardar" (primary): calls `useRecordMovement` (`movements.record`).
   - "Descartar" (tertiary).
5. **After saving:** the card collapses to a `status.success` "Guardado" state with a check icon, and the movements query is invalidated so the list refreshes.

---

## 4. Components

### Shared (`src/components/ui/`)

These are domain-free: they read no settings or data. A value that comes from a setting (language, mask) is a prop, and the screen or feature component passes it from the hook (`useLanguageSetting()`, `useMaskSetting()`).

| Component | File | Props | Notes |
|---|---|---|---|
| Screen | `screen.tsx` | `scroll?`, `padded?` (default on), `withTabBar?` (default on), `style?` | `background.canvas`, gutter `space.4`, reserves `TAB_BAR_HEIGHT` + safe area for the floating tab bar |
| AppText | `app-text.tsx` | `variant?` (a type role, default `body`), `tone?` (`primary`, `secondary`, `tertiary`, `accent`, `danger`, `onAccent`, `onInverse`), `compact?` | `compact` caps font scaling at `compactMaxFontScale` |
| Button | `button.tsx` | `label`, `onPress?`, `variant?` (`primary`, `secondary`, `tertiary`, `destructive`, `floating`), `icon?`, `trailingIcon?`, `disabled?`, `loading?`, `accessibilityHint?`, `accessibilityLabel?` (default `label`) | Min height `minTouchTarget`. `floating` sits over content: white, `radius.lg`, `border.emphasis` ring |
| IconButton | `icon-button.tsx` | `icon`, `accessibilityLabel` (required), `onPress?`, `disabled?`, `selected?`, `tone?` (`standard`, `onAccent`), `size?` | Hit area at least `minTouchTarget` |
| Card, Divider | `card.tsx` | Card: `variant?` (`default`, `raised`), `radiusSize?` (`md`, `lg`), `style?`. Divider: `inset?` | Card keeps a `border.subtle` hairline on both platforms |
| InlineBanner | `inline-banner.tsx` | `tone` (`danger`, `warning`, `success`), `message`, `actionLabel?`, `onAction?` | `status.*` colors |
| LoadingState | `loading-state.tsx` | `label` | A centered spinner, announced to screen readers |
| EmptyState | `empty-state.tsx` | `icon`, `title`, `description?` | Used by the screens that aren't built yet |
| AmountInput | `amount-input.tsx` | `value`, `direction`, `language`, `label`, `accessibilityLabel`, `invalid`, `autoFocus`, `onChangeText(typed)` | A `type.display` amount with the direction's sign, arrow and color, grouped digits, an underline and a pencil; the cursor stays at the end |
| MoneyText | `money-text.tsx` | `amount`, `direction?`, `language`, `masked`, `size?` (`amount`, `display`) | See Money semantics. `ConfirmationCard` passes `masked={false}` |
| PrivacyBadge | `privacy-controls.tsx` | none | Opens the privacy dialog |
| MaskToggle | `privacy-controls.tsx` | `masked`, `onChange(masked)` | Value/onChange pattern; the drawer layout passes `useMaskSetting()` |
| PrivacyHeaderActions | `privacy-controls.tsx` | MaskToggle's props | PrivacyBadge + MaskToggle, for `headerRight` |
| SegmentedControl | `segmented-control.tsx` | `value`, `options` (value, label, `icon?`, `tone?`), `disabled?`, `onChange(value)` | Paper SegmentedButtons; the selected segment uses `status.success.surface`, not electric green, or its option's `tone` with a heavier label and border |
| LanguageToggle | `language-toggle.tsx` | `language`, `onChange(language)` (async) | A SegmentedControl in Settings > General; announces the change in the new language. The route passes `useLanguageSetting()` |
| SettingsPage | `settings-page.tsx` | `title`, `onBack`, `children` | One group of settings, with a way back to the list of groups |
| SettingsRow | `settings-row.tsx` | `label`, `value`, `onPress` | A settings entry, pressable as a whole |
| PaydayRow | `payday-row.tsx` | `payday`, `onPick(day)` (async) | A SettingsRow that opens `PaydayPicker`, and announces the saved day |
| PaydayPicker | `payday-picker.tsx` | `payday`, `onPick(day)`, `onClose` | A dialog with the days 1 to 31; pressing one selects it and "Guardar" confirms it |
| SetupProgress | `setup-progress.tsx` | `steps: SetupStep[]`, each `{ label, isReady, progress?, error? }` | Shows each step as pending, active (with a progress bar when `progress` is set), done or error. `isSetupDone(steps)` tells `SetupGate` (`setup-gate.tsx`) when to show the app |
| SetupGate | `setup-gate.tsx` | `migrations` `{ success, error? }`, `speech` and `language` `{ isReady, error?, downloadProgress }`, `children` | Builds the three setup steps and shows `SetupProgress` until they're done, then `children`. The `(app)` layout passes the migrations hook and `useAgentModels()` |
| RootStack | `root-stack.tsx` | none | The root `Stack`: the tabs, the record-expense modal and the movement form modal, with the modal titles from `useT()` |
| DrawerContent | `drawer-content.tsx` | the drawer's content props, `versionInfo` | Drawer links plus `DrawerFooter`. The drawer layout passes `versionInfo` from `getVersionInfo()` |
| DrawerFooter | `drawer-footer.tsx` | `versionInfo` (`version`, `buildNumber`, `buildLabel`, each nullable) | Holds a caption version line ("Versión 1.0.0 (1)", plus the build label in a variant build, such as " · DEV · LOG"; hidden without a version); its bottom padding is `useRecordBarInset()` + `space.4`, so the floating record bar doesn't cover it |

The progress bar fill is green on an ink-tinted track (`surface.inverse` at 15%) so the bar still reads against white.

### Domain components (in their feature)

| Component | Where | Purpose |
|---|---|---|
| MovementList (rows grouped by date) | `src/features/movements/components/movement-list.tsx` | Virtualized movements list with date headers, an overflow menu per row and the empty state; stacks the amount below the name at large font sizes |
| AgentLauncher | `src/features/agent/components/agent-launcher.tsx` | The green center tab button that opens the agent modal: a sparkles icon (not a mic, since it records nothing) with the word "Asistente" under it |
| VoiceAgentScreen | `src/features/agent/components/voice-agent-screen.tsx` | The agent modal's content: messages, the draft card, the status line and the voice button |
| VoiceButton | `src/features/agent/components/voice-button.tsx` | Hold-to-talk button; takes `phase`, `locked`, `onPressIn`, `onPressOut` |
| AgentStatus | `src/features/agent/components/agent-status.tsx` | The line above the mic: the idle hint, the draft-open message (`locked`) or the current phase with the listening timer |
| MessageBubble | `src/features/agent/components/message-bubble.tsx` | User and assistant bubbles (`streaming` dims the partial answer) |
| ConfirmationCard, DraftOutcome | `src/features/agent/components/confirmation-card.tsx`, `draft-outcome.tsx` | The agent's draft on the movement card; the collapsed saved or discarded state |
| MovementsView | `src/features/movements/components/movements-view.tsx` | A button with the current filter that opens the All / Expenses / Income menu (`MovementFilterMenu`, with a clear button while filtered; not saved), the list with its loading, error and per-filter empty states, and the add button |
| AddMovementButton, MovementFormScreen | `src/features/movements/components/add-movement-button.tsx`, `movement-form-screen.tsx` | The floating "Agregar" button that opens the manual form on the filtered type (bottom right, above the record bar; lists add `ADD_BUTTON_CLEARANCE` below their last row), and that form's screen, where a new movement has a Gasto/Ingreso switch in the money colors and arrows (`MovementTypeSwitch`) |
| DeleteMovementDialog | `src/features/movements/components/delete-movement-dialog.tsx` | Confirms before deleting a movement |
| MovementFormCard | `src/features/movements/components/movement-form-card.tsx` | The card to review or fill in a movement |
| CategoryPicker, ReviewRow, MovementEditForm | `src/features/movements/components/movement-fields.tsx` | The card's fields |

---

## 5. Accessibility (WCAG AA)

The rules are in `.claude/rules/ui/accessibility.md`. These are the measured values behind them.

**Contrast for every text/background pair** (all computed):

| Text / background | Ratio |
|---|---|
| text.primary on canvas / surface / muted | 16.4 / 17.7 / 15.7 |
| text.secondary on canvas / surface / muted | 7.0 / 7.6 / 6.7 |
| text.tertiary on canvas / surface / muted | 5.3 / 5.8 / 5.1 |
| text.onAccent on action.primary / primaryPressed | 10.9 / 7.4 |
| text.onInverse on surface.inverse | 17.7 |
| text.accent / money.income on canvas / surface / muted | 5.0 / 5.4 / 4.8 |
| money.expense / status.danger on canvas / surface / muted | 6.1 / 6.6 / 5.8 |
| status.danger on danger surface | 5.8 |
| status.success on success surface | 5.0 |
| status.warning on warning surface | 5.4 |

**Non-text contrast:**

| Element | Ratio | Result |
|---|---|---|
| border.strong on canvas / surface | 3.4 / 3.6 | passes |
| action.primary on white | 1.6 | fails, so the ring rule in §2.1 applies |

**Touch targets:** every pressable is at least 44×44pt on iOS and 48×48dp on Android, using `hitSlop` where the visual element is smaller.

**Font scaling:** all text scales with the system setting.
- At the largest sizes, MovementRow stacks the amount below the name.
- No fixed-height text containers.
