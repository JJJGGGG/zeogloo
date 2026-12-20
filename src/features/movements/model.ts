import { type AmountError, parseAmount } from '@/domain/money';
import { z, ZodError } from 'zod';

export const MOVEMENT_TYPES = ['expense', 'income'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

/** Which movements the list shows. */
export const MOVEMENT_FILTERS = ['all', ...MOVEMENT_TYPES] as const;
export type MovementFilter = (typeof MOVEMENT_FILTERS)[number];

export function filterMovements(movements: Movement[], filter: MovementFilter): Movement[] {
  return filter === 'all' ? movements : movements.filter((movement) => movement.type === filter);
}

/** The type a filter or route param asks for; anything that isn't income is an expense. */
export function toMovementType(value: unknown): MovementType {
  return value === 'income' ? 'income' : 'expense';
}

/** The categories a movement can have, by its type. These are the values the database stores. */
export const CATEGORIES = {
  expense: ['Salud', 'Comida', 'Entretención', 'Otros'],
  income: ['Sueldo', 'Transferencia', 'Venta', 'Otros'],
} as const satisfies Record<MovementType, readonly string[]>;

/** A saved income or expense. `amount` is positive whole pesos; `type` says which it is. `date` is YYYY-MM-DD. */
export type Movement = {
  id: number;
  name: string;
  category: string;
  amount: number;
  type: MovementType;
  date: string;
};

export type NewMovement = Omit<Movement, 'id'>;

/** Movements of one day, for lists grouped by date. */
export type MovementDay = { date: string; movements: Movement[] };

/** The fields of a movement, one by one. It accepts any category: parseNewMovement checks it against the type. */
export const MovementFieldsSchema = z.object({
  name: z.string().min(2),
  category: z.string(),
  // Whole pesos as a number: text is parsed before it gets here (parseAmount, normalizeModelAmount).
  amount: z.number().int().positive(),
  type: z.enum(MOVEMENT_TYPES),
  date: z.iso.date(),
});

// One schema per type rather than a refinement, which zod skips when another field is already invalid.
const SCHEMA_BY_TYPE = {
  expense: MovementFieldsSchema.extend({ category: z.enum(CATEGORIES.expense) }),
  income: MovementFieldsSchema.extend({ category: z.enum(CATEGORIES.income) }),
};

const IncomeSchema = z.object({ type: z.literal('income') });

/** Validates input as a new movement and drops unknown fields. Throws a ZodError listing the invalid fields. */
export function parseNewMovement(input: unknown): NewMovement {
  // Input with a missing or unknown type is checked as an expense, and fails on its type.
  return SCHEMA_BY_TYPE[IncomeSchema.safeParse(input).success ? 'income' : 'expense'].parse(input);
}

/** Why each user-editable field failed validation, as codes the UI translates. */
export type MovementFieldErrors = {
  name?: 'tooShort';
  category?: 'invalid';
  amount?: AmountError;
  date?: 'invalid';
};

type Issue = ZodError['issues'][number];

// The code depends only on the field (and, for the amount, on the rule). Type issues can't reach the user on the
// other fields: the card's form holds strings, and the date and category come from the picker and the chips.
const FIELD_ERROR_CODE = {
  name: () => 'tooShort',
  category: () => 'invalid',
  amount: (issue) => (issue.code === 'too_small' ? 'zero' : 'invalid'),
  date: () => 'invalid',
} satisfies { [F in keyof MovementFieldErrors]-?: (issue: Issue) => MovementFieldErrors[F] };

const isEditableField = (field: unknown): field is keyof MovementFieldErrors =>
  typeof field === 'string' && Object.hasOwn(FIELD_ERROR_CODE, field);

/** The first error code per user-editable field in a validation error; issues on other paths (such as `type`) are dropped. */
export function movementFieldErrors(error: ZodError): MovementFieldErrors {
  let errors: MovementFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (!isEditableField(field) || errors[field]) continue;
    errors = { ...errors, [field]: FIELD_ERROR_CODE[field](issue) };
  }
  return errors;
}

/** Groups consecutive movements with the same date, keeping their order (a date that reappears starts a new group). */
export function groupByDate(movements: Movement[]): MovementDay[] {
  const days: MovementDay[] = [];
  for (const movement of movements) {
    const last = days[days.length - 1];
    if (last && last.date === movement.date) last.movements.push(movement);
    else days.push({ date: movement.date, movements: [movement] });
  }
  return days;
}

/** The card's fields that show as text until the user opens them; the date and category have their own pickers. */
export type OpenableField = 'amount' | 'name';

/** What the user has done on a movement card. Its owner holds it, so it can outlive the screen. */
export type CardState = {
  form: MovementForm;
  /** Which fields show their input. */
  open: Record<OpenableField, boolean>;
  fieldErrors: MovementFieldErrors;
  // Why the last save attempt was refused; the card words it in the current language.
  failure: SaveFailure['reason'] | null;
};

const ALL_OPEN = { amount: true, name: true };

/** The card to review values: a field with nothing in it (an empty name, an amount of 0) starts open, to be filled in. */
export function newCardState(values: NewMovement): CardState {
  const open = { amount: values.amount === 0, name: values.name === '' };
  return { form: toMovementForm(values), open, fieldErrors: {}, failure: null };
}

/** What a card filled in by hand starts from. Only the type is read: every other value comes from the form. */
export function emptyMovement(type: MovementType, date: string): NewMovement {
  return { name: '', amount: 0, type, category: '', date };
}

/** The card to fill in a movement by hand: every field empty except the date, with the inputs open. */
export function emptyCardState(date: string): CardState {
  return { form: { name: '', amount: '', category: '', date }, open: ALL_OPEN, fieldErrors: {}, failure: null };
}

/** The card to change a saved movement: its values, with the inputs open. */
export function editingCardState(values: NewMovement): CardState {
  return { ...newCardState(values), open: ALL_OPEN };
}

/** The card with one more field showing its input. */
export function withOpenField(card: CardState, field: OpenableField): CardState {
  return { ...card, open: { ...card.open, [field]: true } };
}

/** The card after the user leaves a field: its input closes, unless it holds something that couldn't be saved. */
export function withClosedField(card: CardState, field: OpenableField): CardState {
  const valid = field === 'amount' ? parseAmount(card.form.amount).ok : MovementFieldsSchema.shape.name.safeParse(card.form.name).success;
  if (card.fieldErrors[field] || !valid) return card;
  return { ...card, open: { ...card.open, [field]: false } };
}

/** The card with one field changed; that field's error no longer applies. */
export function withCardField(card: CardState, field: keyof MovementForm, value: string): CardState {
  return { ...card, form: { ...card.form, [field]: value }, fieldErrors: { ...card.fieldErrors, [field]: undefined } };
}

/** The card after a refused save. An invalid amount or name opens so it can be fixed. */
export function withSaveFailure(card: CardState, failure: SaveFailure): CardState {
  if (failure.reason === 'saveFailed') return { ...card, failure: failure.reason };
  const { fieldErrors } = failure;
  const open = { amount: card.open.amount || !!fieldErrors.amount, name: card.open.name || !!fieldErrors.name };
  return { ...card, failure: failure.reason, fieldErrors, open };
}

/** A failed save is either invalid fields, which the card marks, or anything else, which only gets a generic message. */
export type SaveFailure = { ok: false; reason: 'invalid'; fieldErrors: MovementFieldErrors } | { ok: false; reason: 'saveFailed' };
export type SaveResult = { ok: true } | SaveFailure;

/** Why saving failed, for the card: an error code per invalid field, or a failure whose text the user never sees. */
export function toSaveFailure(err: unknown): SaveFailure {
  if (err instanceof ZodError) return { ok: false, reason: 'invalid', fieldErrors: movementFieldErrors(err) };
  return { ok: false, reason: 'saveFailed' };
}

/** The movement card's editable values, as the inputs hold them. */
export type MovementForm = { name: string; amount: string; category: string; date: string };

// An amount of 0 is how a movement says it has none (see emptyMovement), so the input stays empty.
export function toMovementForm(values: NewMovement): MovementForm {
  return { name: values.name, amount: values.amount === 0 ? '' : String(values.amount), category: values.category, date: values.date };
}

/**
 * The edited values to save, or why the edited amount can't be saved, with the other fields' errors
 * so the card marks every invalid field at once.
 */
export type EditedValues = { ok: true; values: NewMovement } | { ok: false; fieldErrors: MovementFieldErrors };

/** What the card saves: the original type with the form's values, which start as the original ones. */
export function editedValues(values: NewMovement, form: MovementForm): EditedValues {
  const amount = parseAmount(form.amount);
  if (amount.ok) return { ok: true, values: { ...form, type: values.type, amount: amount.value } };
  const fields = SCHEMA_BY_TYPE[values.type].pick({ name: true, category: true, date: true }).safeParse(form);
  return { ok: false, fieldErrors: { ...(fields.success ? {} : movementFieldErrors(fields.error)), amount: amount.error } };
}

/** What the amount field keeps of what was typed or pasted: its digits ("$ 4.500" → "4500"). */
export function amountFieldText(typed: string): string {
  return typed.replace(/\D/g, '');
}
