import { SettingsProviders } from '@/test/providers';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { useState } from 'react';
import { type Draft, type DraftResult, type DraftValues, newCardState, withCard } from '../model';
import { ConfirmationCard } from './confirmation-card';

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
const draftOf = (status: Draft['status'], given: DraftValues = values): Draft => ({
  id: 1,
  status,
  values: given,
  card: newCardState(given),
});
const review = draftOf('review');
// As the agent stages it: no category yet.
const staged = draftOf('review', { ...values, category: '' });

type CardProps = Parameters<typeof ConfirmationCard>[0];

// Holds the card's state, as the chat history does on the screen.
function StatefulCard({ initial, ...actions }: Pick<CardProps, 'onConfirm' | 'onDiscard'> & { initial: Draft }) {
  const [draft, setDraft] = useState(initial);
  return <ConfirmationCard draft={draft} onCardChange={(change) => setDraft((d) => withCard(d, change))} {...actions} />;
}

async function renderCard(
  draft: Draft,
  onConfirm: (values: DraftValues) => Promise<DraftResult> = jest.fn(async () => ({ ok: true }) as DraftResult),
) {
  const onDiscard = jest.fn();
  await render(<StatefulCard initial={draft} onConfirm={onConfirm} onDiscard={onDiscard} />, {
    wrapper: SettingsProviders,
  });
  return { onConfirm, onDiscard };
}

beforeEach(async () => {
  await (Storage as any).clear();
});

describe('ConfirmationCard', () => {
  it('shows the draft and says nothing is saved yet', async () => {
    await renderCard(review);

    expect(screen.getByText('Revisa antes de guardar')).toBeTruthy();
    expect(screen.getByText('Aún no se ha guardado nada.')).toBeTruthy();
    expect(screen.getByLabelText('Gasto de $4.500')).toBeTruthy();
    expect(screen.getByLabelText('Nombre: Almuerzo')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Comida' }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it('asks for a category and blocks saving until one is picked', async () => {
    const { onConfirm } = await renderCard(staged);

    expect(screen.getByText('Elige una categoría para guardar.')).toBeTruthy();
    expect(screen.getByLabelText('Guardar').props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.press(screen.getByLabelText('Salud'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onConfirm).toHaveBeenCalledWith({ ...values, category: 'Salud' });
  });

  it('changes the date with the date picker', async () => {
    const { onConfirm } = await renderCard(review);

    await fireEvent.press(screen.getByLabelText(/^Fecha: /));
    await fireEvent.press(screen.getByLabelText('mock-pick-date'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onConfirm).toHaveBeenCalledWith({ ...values, date: '2026-11-20' });
  });

  it('shows the amount even when amounts are masked', async () => {
    await Storage.setItem('mask-amounts', 'true');
    await renderCard(review);
    expect(screen.getByLabelText('Gasto de $4.500')).toBeTruthy();
  });

  it('confirms the draft values unchanged', async () => {
    const { onConfirm } = await renderCard(review);

    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onConfirm).toHaveBeenCalledWith(values);
  });

  it('confirms edited values from the form', async () => {
    const { onConfirm } = await renderCard(review);

    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.press(screen.getByLabelText('Salud'));
    await fireEvent.changeText(screen.getByDisplayValue('Almuerzo'), 'Farmacia');
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onConfirm).toHaveBeenCalledWith({ name: 'Farmacia', amount: 4500, type: 'expense', category: 'Salud', date: '2026-11-25' });
  });

  it('edits the amount keeping only its digits, and saves it with the staged type', async () => {
    const { onConfirm } = await renderCard(review);

    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.changeText(screen.getByDisplayValue('4500'), '8.000');
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onConfirm).toHaveBeenCalledWith({ ...values, amount: 8000 });
  });

  it.each([
    ['', 'Ingresa un monto.'],
    ['0', 'El monto debe ser mayor que 0.'],
  ])('does not save the edited amount %p and says why', async (amount, message) => {
    const { onConfirm } = await renderCard(review);

    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.changeText(screen.getByDisplayValue('4500'), amount);
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByText('Revisa los campos marcados.')).toBeTruthy();
  });

  it('marks an invalid name along with an empty amount', async () => {
    await renderCard(review);

    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.changeText(screen.getByDisplayValue('4500'), '');
    await fireEvent.changeText(screen.getByDisplayValue('Almuerzo'), 'P');
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(screen.getByText('Ingresa un monto.')).toBeTruthy();
    expect(screen.getByText('El nombre debe tener al menos 2 caracteres.')).toBeTruthy();
  });

  it('says why the amount is invalid in the language setting', async () => {
    await Storage.setItem('language', 'en');
    await renderCard(review);

    await fireEvent.press(screen.getByLabelText('Name: Almuerzo'));
    await fireEvent.changeText(screen.getByDisplayValue('4500'), '0');
    await fireEvent.press(screen.getByLabelText('Save'));

    expect(screen.getByText('The amount must be more than 0.')).toBeTruthy();
  });

  it('category chips behave as radio buttons', async () => {
    await renderCard(review);

    expect(screen.getByRole('radio', { name: 'Comida' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole('radio', { name: 'Salud' }).props.accessibilityState).toMatchObject({ selected: false });
  });

  // Every field the schema can reject, as the card shows it after a failed save, in each language.
  const invalidDraft: DraftResult = {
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
    await renderCard(review, jest.fn(async () => invalidDraft));

    await fireEvent.press(screen.getByLabelText(save));

    for (const message of fieldMessages) expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByText(banner)).toBeTruthy();
  });

  it.each([
    ['es', 'Guardar', 'No se pudo guardar. Intenta de nuevo.'],
    ['en', 'Save', "Couldn't save. Try again."],
  ])('in %s, a failed save shows a generic message and stays in review', async (language, save, message) => {
    await Storage.setItem('language', language);
    await renderCard(review, jest.fn(async (): Promise<DraftResult> => ({ ok: false, reason: 'saveFailed' })));

    await fireEvent.press(screen.getByLabelText(save));

    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByDisplayValue('4500')).toBeNull();
  });

  it('stays in the edit form when a save fails there', async () => {
    await renderCard(review, jest.fn(async (): Promise<DraftResult> => ({ ok: false, reason: 'saveFailed' })));

    await fireEvent.press(screen.getByLabelText('Nombre: Almuerzo'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(screen.getByText('No se pudo guardar. Intenta de nuevo.')).toBeTruthy();
    expect(screen.getByDisplayValue('4500')).toBeTruthy();
  });

  it('clears the date error once a new date is picked', async () => {
    await renderCard(review, jest.fn(async () => invalidDraft));

    await fireEvent.press(screen.getByLabelText('Guardar'));
    await fireEvent.press(screen.getByLabelText(/^Fecha:/));
    await fireEvent.press(screen.getByLabelText('mock-pick-date'));

    expect(screen.queryByText('Elige una fecha válida.')).toBeNull();
  });

  it('discard calls onDiscard and never onConfirm', async () => {
    const { onConfirm, onDiscard } = await renderCard(review);

    await fireEvent.press(screen.getByLabelText('Descartar'));

    expect(onDiscard).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('disables discard while saving', async () => {
    await renderCard(draftOf('saving'));
    expect(screen.getByLabelText('Descartar').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('collapses to a saved confirmation', async () => {
    await renderCard(draftOf('saved'));
    expect(screen.getByText('Guardado: Almuerzo')).toBeTruthy();
    expect(screen.queryByLabelText('Guardar')).toBeNull();
  });

  it('collapses to discarded', async () => {
    await renderCard(draftOf('discarded'));
    expect(screen.getByText('Descartado')).toBeTruthy();
  });
});
