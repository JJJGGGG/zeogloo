import { SettingsProviders } from '@/test/providers';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { useState } from 'react';
import { Keyboard } from 'react-native';
import { type NewMovement, newCardState, type SaveResult } from '../model';
import { MovementFormCard } from './movement-form-card';

// The native picker is replaced by a button that "picks" 2026-11-20.
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = require('react-native');
  return function MockDateTimePicker({ onChange }: { onChange: (e: { type: string }, d?: Date) => void }) {
    return (
      <Pressable accessibilityLabel="mock-pick-date" onPress={() => onChange({ type: 'set' }, new Date(2026, 10, 20))}>
        <Text>picker</Text>
      </Pressable>
    );
  };
});

const values = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: 'Comida', date: '2026-11-25' };
// No category picked yet, as the agent stages a draft.
const uncategorized = { ...values, category: '' };

type CardProps = Parameters<typeof MovementFormCard>[0];

// Holds the card's state, as its owner does on a screen.
function StatefulCard({ values: initial, onSave }: Pick<CardProps, 'values' | 'onSave'>) {
  const [card, setCard] = useState(() => newCardState(initial));
  return (
    <MovementFormCard
      values={initial}
      card={card}
      saving={false}
      cancelLabel="Cancelar"
      onSave={onSave}
      onCancel={jest.fn()}
      onCardChange={setCard}
    />
  );
}

async function renderCard(
  given: NewMovement,
  onSave: (values: NewMovement) => Promise<SaveResult> = jest.fn(async () => ({ ok: true }) as SaveResult),
) {
  await render(<StatefulCard values={given} onSave={onSave} />, { wrapper: SettingsProviders });
  return { onSave };
}

beforeEach(async () => {
  await (Storage as any).clear();
});

describe('MovementFormCard', () => {
  it('asks for a category and blocks saving until one is picked', async () => {
    const { onSave } = await renderCard(uncategorized);

    expect(screen.getByText('Elige una categoría para guardar.')).toBeTruthy();
    expect(screen.getByLabelText('Guardar').props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.press(screen.getByLabelText('Salud'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onSave).toHaveBeenCalledWith({ ...values, category: 'Salud' });
  });

  it('offers the income categories for an income', async () => {
    await renderCard({ ...uncategorized, type: 'income' });

    for (const category of ['Sueldo', 'Transferencia', 'Venta', 'Otros']) expect(screen.getByLabelText(category)).toBeTruthy();
    expect(screen.queryByLabelText('Comida')).toBeNull();
  });

  it('changes the date with the date picker', async () => {
    const { onSave } = await renderCard(values);

    await fireEvent.press(screen.getByLabelText(/^Fecha: /));
    await fireEvent.press(screen.getByLabelText('mock-pick-date'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onSave).toHaveBeenCalledWith({ ...values, date: '2026-11-20' });
  });

  it('shows the amount even when amounts are masked', async () => {
    await Storage.setItem('mask-amounts', 'true');
    await renderCard(values);
    expect(screen.getByLabelText('Gasto de $4.500')).toBeTruthy();
  });

  it('opens only the amount when it is pressed, with the focus on it', async () => {
    await renderCard(values);

    await fireEvent.press(screen.getByLabelText('Gasto de $4.500'));

    expect(screen.getByLabelText('Monto del gasto').props.autoFocus).toBe(true);
    expect(screen.getByLabelText('Nombre: Almuerzo')).toBeTruthy();
  });

  it('opens only the name when it is pressed', async () => {
    await renderCard(values);

    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));

    expect(screen.getByDisplayValue('Almuerzo')).toBeTruthy();
    expect(screen.queryByLabelText('Monto del gasto')).toBeNull();
  });

  it.each([
    ['Gasto de $4.500', 'Monto del gasto', '8000', 'Gasto de $8.000'],
    ['Nombre: Almuerzo', 'Nombre', 'Farmacia', 'Nombre: Farmacia'],
  ])('closes %p when the user leaves it, showing what was typed', async (closed, input, typed, shown) => {
    await renderCard(values);

    await fireEvent.press(screen.getByLabelText(closed));
    await fireEvent.changeText(screen.getByLabelText(input), typed);
    await fireEvent(screen.getByLabelText(input), 'blur');

    expect(screen.queryByLabelText(input)).toBeNull();
    expect(screen.getByLabelText(shown)).toBeTruthy();
  });

  it.each([
    ['a category chip', 'Salud'],
    ['the date', /^Fecha: /],
  ])('dismisses the keyboard when %s is pressed', async (_, label) => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await renderCard(values);

    await fireEvent.press(screen.getByLabelText(label));

    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it('dismisses the keyboard on a tap on the card itself, but not on a part of the field being typed in', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await renderCard(values);
    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.press(screen.getByLabelText('Gasto de $4.500'));

    await fireEvent.press(screen.getByText('Nombre'));
    await fireEvent.press(screen.getByText('Monto'));
    expect(dismiss).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Categoría'));
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it('confirms edited values from the form', async () => {
    const { onSave } = await renderCard(values);

    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.press(screen.getByLabelText('Salud'));
    await fireEvent.changeText(screen.getByDisplayValue('Almuerzo'), 'Farmacia');
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onSave).toHaveBeenCalledWith({ name: 'Farmacia', amount: 4500, type: 'expense', category: 'Salud', date: '2026-11-25' });
  });

  it('edits the amount keeping only its digits, and saves it with the staged type', async () => {
    const { onSave } = await renderCard(values);

    await fireEvent.press(screen.getByLabelText('Gasto de $4.500'));
    await fireEvent.changeText(screen.getByDisplayValue('4.500'), '8.000');
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onSave).toHaveBeenCalledWith({ ...values, amount: 8000 });
  });

  it.each([
    ['', 'Ingresa un monto.'],
    ['0', 'El monto debe ser mayor que 0.'],
  ])('does not save the edited amount %p and says why', async (amount, message) => {
    const { onSave } = await renderCard(values);

    await fireEvent.press(screen.getByLabelText('Gasto de $4.500'));
    await fireEvent.changeText(screen.getByDisplayValue('4.500'), amount);
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByText('Revisa los campos marcados.')).toBeTruthy();
  });

  it('marks an invalid name along with an empty amount', async () => {
    await renderCard(values);

    await fireEvent.press(screen.getByLabelText('Gasto de $4.500'));
    await fireEvent.changeText(screen.getByDisplayValue('4.500'), '');
    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.changeText(screen.getByDisplayValue('Almuerzo'), 'P');
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(screen.getByText('Ingresa un monto.')).toBeTruthy();
    expect(screen.getByText('El nombre debe tener al menos 2 caracteres.')).toBeTruthy();
  });

  it('says why the amount is invalid in the language setting', async () => {
    await Storage.setItem('language', 'en');
    await renderCard(values);

    await fireEvent.press(screen.getByLabelText(/^Expense of /));
    await fireEvent.changeText(screen.getByDisplayValue('4,500'), '0');
    await fireEvent.press(screen.getByLabelText('Save'));

    expect(screen.getByText('The amount must be more than 0.')).toBeTruthy();
  });

  it('category chips behave as radio buttons', async () => {
    await renderCard(values);

    expect(screen.getByRole('radio', { name: 'Comida' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole('radio', { name: 'Salud' }).props.accessibilityState).toMatchObject({ selected: false });
  });

  // Every field the schema can reject, as the card shows it after a failed save, in each language.

  const invalidDraft: SaveResult = {
    ok: false,
    reason: 'invalid',
    fieldErrors: { name: 'tooShort', amount: 'invalid', category: 'invalid', date: 'invalid' },
  };

  it.each([
    [
      'es',
      'Guardar',
      'Revisa los campos marcados.',
      [
        'El nombre debe tener al menos 2 caracteres.',
        'Ingresa un monto válido.',
        'Elige una categoría.',
        'Elige una fecha válida.',
      ],
    ],
    [
      'en',
      'Save',
      'Check the highlighted fields.',
      ['The name must have at least 2 characters.', 'Enter a valid amount.', 'Pick a category.', 'Pick a valid date.'],
    ],
  ])('shows each field error translated in %s when saving fails', async (language, save, banner, fieldMessages) => {
    await Storage.setItem('language', language);
    await renderCard(values, jest.fn(async () => invalidDraft));

    await fireEvent.press(screen.getByLabelText(save));

    for (const message of fieldMessages) expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByText(banner)).toBeTruthy();
  });

  it.each([
    ['es', 'Guardar', 'No se pudo guardar. Intenta de nuevo.'],
    ['en', 'Save', "Couldn't save. Try again."],
  ])('in %s, a failed save shows a generic message and stays in review', async (language, save, message) => {
    await Storage.setItem('language', language);
    await renderCard(values, jest.fn(async (): Promise<SaveResult> => ({ ok: false, reason: 'saveFailed' })));

    await fireEvent.press(screen.getByLabelText(save));

    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByDisplayValue('4.500')).toBeNull();
  });

  it('keeps a field open when a save fails', async () => {
    await renderCard(values, jest.fn(async (): Promise<SaveResult> => ({ ok: false, reason: 'saveFailed' })));

    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(screen.getByText('No se pudo guardar. Intenta de nuevo.')).toBeTruthy();
    expect(screen.getByDisplayValue('Almuerzo')).toBeTruthy();
  });

  it('clears the date error once a new date is picked', async () => {
    await renderCard(values, jest.fn(async () => invalidDraft));

    await fireEvent.press(screen.getByLabelText('Guardar'));
    await fireEvent.press(screen.getByLabelText(/^Fecha:/));
    await fireEvent.press(screen.getByLabelText('mock-pick-date'));

    expect(screen.queryByText('Elige una fecha válida.')).toBeNull();
  });
});
