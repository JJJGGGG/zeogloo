import { ZodError } from 'zod';
import {
  amountFieldText,
  CATEGORIES,
  editedValues,
  editingCardState,
  emptyCardState,
  emptyMovement,
  filterMovements,
  groupByDate,
  type Movement,
  movementFieldErrors,
  MovementFieldsSchema,
  newCardState,
  parseNewMovement,
  toMovementForm,
  toMovementType,
  toSaveFailure,
  withCardField,
  withClosedField,
  withOpenField,
  withSaveFailure,
} from './model';

const valid = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: 'Comida', date: '2026-11-25' };

describe('MovementFieldsSchema', () => {
  it('accepts a valid movement', () => {
    expect(MovementFieldsSchema.parse(valid)).toEqual(valid);
  });

  // Text is parsed before saving (parseAmount, normalizeModelAmount), so the schema takes numbers only.
  it.each(['4500', '4.500', '', 0, -0, -4500, -4500.5, NaN, Infinity, null, undefined, true, false, [], ['']])(
    'rejects amount %p',
    (amount) => {
      const result = MovementFieldsSchema.safeParse({ ...valid, amount });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path)).toContainEqual(['amount']);
    },
  );

  it('rejects names shorter than 2 characters', () => {
    expect(MovementFieldsSchema.safeParse({ ...valid, name: 'P' }).success).toBe(false);
  });

  it('accepts a 2-character name', () => {
    expect(MovementFieldsSchema.safeParse({ ...valid, name: 'Té' }).success).toBe(true);
  });

  it('accepts an income', () => {
    expect(MovementFieldsSchema.parse({ ...valid, type: 'income' }).type).toBe('income');
  });

  it.each(['gasto', '', undefined])('rejects type %p', (type) => {
    expect(MovementFieldsSchema.safeParse({ ...valid, type }).success).toBe(false);
  });

  it.each(['25-11-2026', '2026-13-01', 'ayer', ''])('rejects non-ISO date %p', (date) => {
    expect(MovementFieldsSchema.safeParse({ ...valid, date }).success).toBe(false);
  });
});

describe('movementFieldErrors', () => {
  const errorsFor = (input: object) => {
    const result = MovementFieldsSchema.safeParse({ ...valid, ...input });
    if (result.success) throw new Error('expected invalid input');
    return movementFieldErrors(result.error);
  };

  it.each([
    [{ name: 'P' }, { name: 'tooShort' }],
    [{ category: 3 }, { category: 'invalid' }],
    [{ date: 'ayer' }, { date: 'invalid' }],
    [{ amount: 0 }, { amount: 'zero' }],
    [{ amount: -4500 }, { amount: 'zero' }],
    [{ amount: 4500.5 }, { amount: 'invalid' }],
    [{ amount: NaN }, { amount: 'invalid' }],
    [{ amount: '4500' }, { amount: 'invalid' }],
  ])('maps %p to %p', (input, codes) => {
    expect(errorsFor(input)).toEqual(codes);
  });

  it('reports every invalid field at once', () => {
    expect(errorsFor({ name: 'P', amount: 0, date: '' })).toEqual({ name: 'tooShort', amount: 'zero', date: 'invalid' });
  });

  it('drops issues on fields the user cannot edit', () => {
    expect(errorsFor({ type: 'gasto' })).toEqual({});
  });
});

describe('filterMovements', () => {
  const lunch: Movement = { ...valid, id: 1 };
  const salary: Movement = { ...valid, id: 2, type: 'income', category: 'Sueldo' };

  it.each([
    ['all', [lunch, salary]],
    ['expense', [lunch]],
    ['income', [salary]],
  ] as const)('shows %s', (filter, shown) => {
    expect(filterMovements([lunch, salary], filter)).toEqual(shown);
  });
});

describe('toMovementType', () => {
  it.each([
    ['income', 'income'],
    ['expense', 'expense'],
    ['gasto', 'expense'],
    [undefined, 'expense'],
  ])('reads %p as %s', (value, type) => {
    expect(toMovementType(value)).toBe(type);
  });
});

describe('parseNewMovement', () => {
  it('returns the validated movement without unknown fields', () => {
    expect(parseNewMovement({ ...valid, id: 999, extra: true })).toEqual(valid);
  });

  const categories = [
    ...CATEGORIES.expense.map((category) => ['expense', category] as const),
    ...CATEGORIES.income.map((category) => ['income', category] as const),
  ];

  it.each(categories)('accepts an %s with category %s', (type, category) => {
    expect(parseNewMovement({ ...valid, type, category })).toEqual({ ...valid, type, category });
  });

  it.each([
    ['expense', 'Sueldo'],
    ['income', 'Comida'],
    ['expense', 'Transporte'],
  ])('rejects an %s with category %s, along with the other invalid fields', (type, category) => {
    const result = () => parseNewMovement({ ...valid, type, category, name: 'P' });
    expect(result).toThrow(ZodError);
    try {
      result();
    } catch (error) {
      expect(movementFieldErrors(error as ZodError)).toEqual({ name: 'tooShort', category: 'invalid' });
    }
  });

  it('throws a ZodError naming each invalid field', () => {
    const error = (() => {
      try {
        parseNewMovement({ ...valid, name: 'P', category: 'Nada' });
      } catch (e) {
        return e;
      }
    })();
    expect(error).toBeInstanceOf(ZodError);
    expect((error as ZodError).issues.map((issue) => issue.path[0])).toEqual(['name', 'category']);
  });
});

describe('groupByDate', () => {
  const movement = (id: number, date: string): Movement => ({ ...valid, id, date });

  it('returns no groups for no movements', () => {
    expect(groupByDate([])).toEqual([]);
  });

  it('groups consecutive movements by date, keeping their order', () => {
    const [a, b, c] = [movement(1, '2026-11-20'), movement(3, '2026-11-25'), movement(2, '2026-11-25')];
    expect(groupByDate([a, b, c])).toEqual([
      { date: '2026-11-20', movements: [a] },
      { date: '2026-11-25', movements: [b, c] },
    ]);
  });

  it('starts a new group when a date reappears after another date', () => {
    const [a, b, c] = [movement(1, '2026-11-25'), movement(2, '2026-11-20'), movement(3, '2026-11-25')];
    expect(groupByDate([a, b, c]).map((day) => day.date)).toEqual(['2026-11-25', '2026-11-20', '2026-11-25']);
  });
});

describe('movement card', () => {
  const values = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: '', date: '2026-11-25' };

  const closed = { amount: false, name: false };
  const opened = { amount: true, name: true };

  it('newCardState starts from the values, with nothing open and no errors', () => {
    expect(newCardState(values)).toEqual({ form: toMovementForm(values), open: closed, fieldErrors: {}, failure: null });
  });

  it.each([
    ['an empty amount', { amount: 0 }, { amount: true, name: false }, ''],
    ['an empty name', { name: '' }, { amount: false, name: true }, '4500'],
    ['nothing in it', { name: '', amount: 0 }, opened, ''],
  ])('newCardState opens only the fields that have nothing in them (%s)', (_label, change, open, amount) => {
    const card = newCardState({ ...values, ...change });

    expect(card.open).toEqual(open);
    expect(card.form.amount).toBe(amount);
  });

  it('emptyCardState opens the inputs with everything but the date empty', () => {
    expect(emptyCardState('2026-11-25')).toEqual({
      form: { name: '', amount: '', category: '', date: '2026-11-25' },
      open: opened,
      fieldErrors: {},
      failure: null,
    });
  });

  it.each(['expense', 'income'] as const)('emptyMovement of type %s has nothing filled in', (type) => {
    expect(emptyMovement(type, '2026-11-25')).toEqual({ name: '', amount: 0, type, category: '', date: '2026-11-25' });
  });

  it('editingCardState holds the values with the inputs open', () => {
    expect(editingCardState(values)).toEqual({ ...newCardState(values), open: opened });
  });

  it('withOpenField opens that field and leaves the others as they were', () => {
    const amountOpen = withOpenField(newCardState(values), 'amount');
    expect(amountOpen).toEqual({ ...newCardState(values), open: { amount: true, name: false } });
    expect(withOpenField(amountOpen, 'name').open).toEqual(opened);
  });

  it.each([
    ['amount', '8000'],
    ['name', 'Pan'],
  ] as const)('withClosedField closes the %s holding %p', (field, value) => {
    const card = withCardField(editingCardState(values), field, value);
    expect(withClosedField(card, field).open).toEqual({ amount: true, name: true, [field]: false });
  });

  it.each([
    ['amount', ''],
    ['amount', '0'],
    ['name', 'P'],
  ] as const)('withClosedField keeps the %s open while it holds %p', (field, value) => {
    const card = withCardField(editingCardState(values), field, value);
    expect(withClosedField(card, field)).toEqual(card);
  });

  it('withClosedField keeps a field open while a save marked it', () => {
    const card = { ...editingCardState(values), fieldErrors: { name: 'tooShort' as const } };
    expect(withClosedField(card, 'name')).toEqual(card);
  });

  it('withCardField changes the field and clears only its error', () => {
    const card = { ...newCardState(values), fieldErrors: { name: 'tooShort' as const, date: 'invalid' as const } };
    const changed = withCardField(card, 'name', 'Farmacia');
    expect(changed.form).toEqual({ ...card.form, name: 'Farmacia' });
    expect(changed.fieldErrors).toEqual({ date: 'invalid' });
  });

  it('withSaveFailure marks the invalid fields and opens the ones that need typing', () => {
    const fieldErrors = { amount: 'invalid' as const };
    expect(withSaveFailure(newCardState(values), { ok: false, reason: 'invalid', fieldErrors })).toEqual({
      ...newCardState(values),
      failure: 'invalid',
      fieldErrors,
      open: { amount: true, name: false },
    });
  });

  it('withSaveFailure opens an invalid name and leaves an open amount open', () => {
    const card = withOpenField(newCardState(values), 'amount');
    const failed = withSaveFailure(card, { ok: false, reason: 'invalid', fieldErrors: { name: 'tooShort' } });
    expect(failed.open).toEqual({ amount: true, name: true });
  });

  it('withSaveFailure keeps the card as it was when the save itself failed', () => {
    expect(withSaveFailure(newCardState(values), { ok: false, reason: 'saveFailed' })).toEqual({
      ...newCardState(values),
      failure: 'saveFailed',
    });
  });

  it('toSaveFailure returns an error code per invalid field of a ZodError', () => {
    const err = new ZodError([
      { code: 'custom', path: ['name'], message: 'x', input: 'P' },
      { code: 'custom', path: ['date'], message: 'y', input: 'ayer' },
      { code: 'custom', path: ['id'], message: 'z', input: 1 },
      { code: 'custom', path: [0], message: 'w', input: 1 },
    ] as any);

    expect(toSaveFailure(err)).toEqual({ ok: false, reason: 'invalid', fieldErrors: { name: 'tooShort', date: 'invalid' } });
  });

  it('toMovementForm shows the amount as digits', () => {
    expect(toMovementForm(values)).toEqual({ name: 'Almuerzo', amount: '4500', category: '', date: '2026-11-25' });
  });

  it('editedValues saves the edited values with the original type', () => {
    const form = { name: 'Farmacia', amount: '8000', category: 'Salud', date: '2026-11-20' };
    expect(editedValues(values, form)).toEqual({
      ok: true,
      values: { name: 'Farmacia', amount: 8000, type: 'expense', category: 'Salud', date: '2026-11-20' },
    });
  });

  it('editedValues rejects a category of the other type', () => {
    const form = { ...toMovementForm(values), category: 'Sueldo', amount: '' };
    expect(editedValues(values, form)).toEqual({ ok: false, fieldErrors: { category: 'invalid', amount: 'empty' } });
  });

  it.each([
    ['', 'empty'],
    ['0', 'zero'],
    ['8.000', 'invalid'],
    ['-8000', 'invalid'],
  ])('editedValues reports amount %p as %s', (amount, amountError) => {
    const form = { ...toMovementForm(values), category: 'Comida', amount };
    expect(editedValues(values, form)).toEqual({ ok: false, fieldErrors: { amount: amountError } });
  });

  it('editedValues reports the other invalid fields along with the amount', () => {
    const result = editedValues(values, { ...toMovementForm(values), name: 'P', category: 'Comida', amount: '' });
    expect(result).toEqual({ ok: false, fieldErrors: { name: 'tooShort', amount: 'empty' } });
  });

  it.each([
    ['4500', '4500'],
    ['4.500', '4500'],
    ['$ 4.500', '4500'],
    ['-12', '12'],
    ['abc', ''],
    ['', ''],
  ])('amountFieldText keeps only the digits of %p', (typed, kept) => {
    expect(amountFieldText(typed)).toBe(kept);
  });

  it.each([new Error('disk full'), 'boom'])('toSaveFailure reports %p as a save failure without its text', (err) => {
    expect(toSaveFailure(err)).toEqual({ ok: false, reason: 'saveFailed' });
  });
});
