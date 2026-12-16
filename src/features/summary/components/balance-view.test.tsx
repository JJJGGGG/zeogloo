import { ServicesContext } from '@/hooks/services';
import { SettingsProviders } from '@/test/providers';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import type { ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { createSummaryService } from '../service';
import { BalanceView } from './balance-view';

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useFocusEffect: (effect: () => void) => useEffect(effect) };
});
jest.mock('@/utils/clock/today', () => ({ getTodayDate: () => '2026-12-16' }));
// The native picker can't render in Jest: this one picks the 30th.
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable } = require('react-native');
  return function MockPicker({ onValueChange }: any) {
    return <Pressable accessibilityLabel="pick" onPress={() => onValueChange({}, new Date(2026, 10, 30))} />;
  };
});

const base = { id: 1, name: 'Algo', category: 'Otros', date: '2026-12-01' };

let queryClient: QueryClient;

beforeEach(async () => {
  await (Storage as any).clear();
});

// An uncleared QueryClient keeps timers alive and Jest never exits.
afterEach(() => {
  queryClient.clear();
});

async function renderView({ income = 0, spending = 0, payday = '30' as string | null, failures = 0 } = {}) {
  if (payday) await Storage.setItem('payday', payday);
  const movements = [
    { ...base, type: 'income' as const, amount: income },
    { ...base, type: 'expense' as const, amount: spending },
  ].filter(({ amount }) => amount > 0);
  let failing = failures;
  const list = async () => {
    if (failing-- > 0) throw new Error('No database');
    return movements;
  };
  const summary = createSummaryService({ movements: { list } });
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ServicesContext.Provider value={{ summary } as any}>
        <SettingsProviders>{children}</SettingsProviders>
      </ServicesContext.Provider>
    </QueryClientProvider>
  );
  return render(<BalanceView />, { wrapper });
}

const barWidth = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).width;

it('asks for the payday before showing anything, then says where to change it', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await renderView({ payday: null });
  expect(screen.queryByText('Te queda este período')).toBeNull();

  await fireEvent.press(screen.getByLabelText('Elegir día de pago'));
  await fireEvent.press(screen.getByLabelText('pick'));

  expect(await screen.findByText('Te queda este período')).toBeOnTheScreen();
  expect(screen.getByText('Puedes cambiarlo en Ajustes')).toBeOnTheScreen();
  expect(announce).toHaveBeenCalledWith('Día de pago guardado: día 30. Puedes cambiarlo en Ajustes');
  await fireEvent.press(screen.getByLabelText('Entendido'));
  expect(screen.queryByText('Puedes cambiarlo en Ajustes')).toBeNull();
});

it('says the balance could not be calculated and tries again on request', async () => {
  await renderView({ income: 5000, failures: 1 });

  expect(await screen.findByText('No se pudo calcular tu balance.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Reintentar'));

  expect(await screen.findByText('Te queda este período')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudo calcular tu balance.')).toBeNull();
});

it('shows the period, what is left, the share spent and both bars on one scale', async () => {
  await renderView({ income: 900000, spending: 342000 });

  expect(await screen.findByText(/^30 nov\.? – 29 dic\.? · día 17 de 30$/)).toBeOnTheScreen();
  expect(screen.getByText('$558.000')).toBeOnTheScreen();
  expect(screen.getByText('Has gastado el 38% de tus ingresos')).toBeOnTheScreen();
  expect(screen.getByText('+$900.000')).toBeOnTheScreen();
  expect(screen.getByText('−$342.000')).toBeOnTheScreen();
  expect(barWidth('income-bar')).toBe('100%');
  expect(barWidth('expense-bar')).toBe('38%');
  expect(screen.queryByText('Puedes cambiarlo en Ajustes')).toBeNull();
});

it('shows a negative amount and a longer spending bar when spending is above income', async () => {
  await renderView({ income: 200000, spending: 400000 });

  expect(await screen.findByText('−$200.000')).toBeOnTheScreen();
  expect(barWidth('income-bar')).toBe('50%');
  expect(barWidth('expense-bar')).toBe('100%');
});

it('says there is no income instead of a percentage and a bar', async () => {
  await renderView({ spending: 5000 });

  expect(await screen.findByText('Aún no hay ingresos registrados')).toBeOnTheScreen();
  expect(screen.getByText('Nada registrado aún')).toBeOnTheScreen();
  expect(screen.queryByTestId('income-bar')).toBeNull();
});

it('says there is no spending instead of an empty bar', async () => {
  await renderView({ income: 5000 });

  expect(await screen.findByText('Aún no hay gastos registrados')).toBeOnTheScreen();
  expect(screen.queryByTestId('expense-bar')).toBeNull();
});

it('hides the amounts but keeps the percentage and bars when masked', async () => {
  await Storage.setItem('mask-amounts', 'true');
  await renderView({ income: 900000, spending: 342000 });

  expect(await screen.findByText('Has gastado el 38% de tus ingresos')).toBeOnTheScreen();
  expect(screen.queryByText(/\d\.\d{3}/)).toBeNull();
  expect(barWidth('expense-bar')).toBe('38%');
});
