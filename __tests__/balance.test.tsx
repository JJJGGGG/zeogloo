// The Balance screen over a real database, through its route entry. Lives outside src/app/ because
// expo-router would load a test file there as a route.
import Balance from '@/app/(app)/(tabs)/(drawer)/balance';
import { createServices, type Services } from '@/container';
import { createQueryClient } from '@/hooks/QueryProvider';
import { ServicesContext } from '@/hooks/services';
import { SettingsProviders } from '@/test/providers';
import { createTestDb } from '@/test/testDb';
import { getTodayDate } from '@/utils/clock/today';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useFocusEffect: (effect: () => void) => useEffect(effect) };
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

let services: Services;
let queryClient: QueryClient;

beforeEach(async () => {
  await (Storage as any).clear();
  await Storage.setItem('payday', '1');
  services = createServices(await createTestDb());
  queryClient = createQueryClient();
});

// Cached queries hold gc timers that keep a single-file Jest run from exiting.
afterEach(() => {
  queryClient.clear();
});

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={queryClient}>
        <ServicesContext.Provider value={services}>
          <SettingsProviders>{children}</SettingsProviders>
        </ServicesContext.Provider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

it('shows what is left of the period from the saved movements', async () => {
  const date = getTodayDate();
  await services.movements.record({ name: 'Pago', category: 'Sueldo', amount: 900000, type: 'income', date });
  await services.movements.record({ name: 'Almuerzo', category: 'Comida', amount: 4500, type: 'expense', date });

  await render(<Balance />, { wrapper: Wrapper });

  expect(await screen.findByText('$895.500')).toBeOnTheScreen();
});
