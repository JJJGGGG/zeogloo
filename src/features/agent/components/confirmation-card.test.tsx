import { SettingsProviders } from '@/test/providers';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { useState } from 'react';
import { newCardState, type SaveResult } from '@/features/movements/model';
import { type Draft, type DraftValues, withCard } from '../model';
import { ConfirmationCard } from './confirmation-card';

const values = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: 'Comida', date: '2026-11-25' };
const draftOf = (status: Draft['status'], given: DraftValues = values): Draft => ({
  id: 1,
  status,
  values: given,
  card: newCardState(given),
});
const review = draftOf('review');

type CardProps = Parameters<typeof ConfirmationCard>[0];

// Holds the card's state, as the chat history does on the screen.
function StatefulCard({ initial, ...actions }: Pick<CardProps, 'onConfirm' | 'onDiscard'> & { initial: Draft }) {
  const [draft, setDraft] = useState(initial);
  return <ConfirmationCard draft={draft} onCardChange={(change) => setDraft((d) => withCard(d, change))} {...actions} />;
}

async function renderCard(
  draft: Draft,
  onConfirm: (values: DraftValues) => Promise<SaveResult> = jest.fn(async () => ({ ok: true }) as SaveResult),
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

  it('confirms the draft values unchanged', async () => {
    const { onConfirm } = await renderCard(review);

    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(onConfirm).toHaveBeenCalledWith(values);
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
