import { SettingsProviders } from '@/test/providers';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { PaydayRow } from './payday-row';

// Nested as in the app, where a dialog is mounted above the settings providers and can't read them.
const Wrapper = ({ children }: { children: ReactNode }) => (
  <PaperProvider>
    <SettingsProviders>{children}</SettingsProviders>
  </PaperProvider>
);

const renderRow = (payday: number | null, onPick = jest.fn()) =>
  render(<PaydayRow payday={payday} onPick={onPick} />, { wrapper: Wrapper });

it('says the payday is not set', async () => {
  await renderRow(null);

  expect(screen.getByLabelText('Día de pago: Sin definir')).toBeOnTheScreen();
});

it('marks the saved day, and reports and announces the picked one only once confirmed', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const onPick = jest.fn(async () => {});
  await renderRow(31, onPick);

  await fireEvent.press(screen.getByLabelText('Día de pago: Día 31'));
  expect(screen.getAllByRole('radio')).toHaveLength(31);
  expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName('Día 31');
  await fireEvent.press(screen.getByLabelText('Día 25'));
  expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName('Día 25');
  expect(onPick).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Guardar'));

  expect(onPick).toHaveBeenCalledWith(25);
  expect(announce).toHaveBeenCalledWith('Día de pago guardado: día 25');
  expect(screen.queryByRole('radio')).toBeNull();
});

it('keeps the payday when the picker is cancelled, even with another day selected', async () => {
  const onPick = jest.fn();
  await renderRow(30, onPick);

  await fireEvent.press(screen.getByLabelText('Día de pago: Día 30'));
  expect(screen.getByText('En los meses sin ese día, cuenta el último.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Día 5'));
  await fireEvent.press(screen.getByLabelText('Cancelar'));

  expect(onPick).not.toHaveBeenCalled();
  expect(screen.queryByRole('radio')).toBeNull();
});

it('can’t confirm before a day is selected', async () => {
  await renderRow(null);

  await fireEvent.press(screen.getByLabelText('Día de pago: Sin definir'));

  expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
});
