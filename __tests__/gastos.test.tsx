// The movements screen's filters, add button and loading, error and empty states, through its route entry.
// Lives outside src/app/ because expo-router would load a test file there as a route.
import Gastos from '@/app/(app)/(tabs)/(drawer)/gastos';
import { createServices, type Services } from '@/container';
import { createQueryClient } from '@/hooks/QueryProvider';
import { queryKeys } from '@/hooks/queryKeys';
import { ServicesContext } from '@/hooks/services';
import type { Movement } from '@/features/movements';
import { createTestDb } from '@/test/testDb';
import { SettingsProviders } from '@/test/providers';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Paper's menu opens only after measuring its anchor on a device, so it is replaced by one that shows its items at once.
jest.mock('react-native-paper', () => {
  const actual = jest.requireActual('react-native-paper');
  const Menu = ({ visible, anchor, children }: { visible: boolean; anchor: ReactNode; children: ReactNode }) => (
    <>
      {anchor}
      {visible && children}
    </>
  );
  Menu.Item = actual.Menu.Item;
  return { ...actual, Menu };
});

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

let services: Services;
let queryClient: QueryClient;

beforeEach(async () => {
  mockPush.mockClear();
  await (Storage as any).clear();
  services = createServices(await createTestDb());
  queryClient = createQueryClient();
});

// Cached queries hold gc timers that keep a single-file Jest run from exiting.
afterEach(() => {
  queryClient.clear();
  jest.restoreAllMocks();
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

const renderScreen = () => render(<Gastos />, { wrapper: Wrapper });

async function pickFilter(name: string) {
  await fireEvent.press(screen.getByLabelText(/^Filtrar: /));
  await fireEvent.press(screen.getByLabelText(name));
}

describe('Movements screen', () => {
  it.each([
    ['Todos', 'expense'],
    ['Gastos', 'expense'],
    ['Ingresos', 'income'],
  ])('opens the form from the add button, under the %s filter, for a new %s', async (filter, type) => {
    await renderScreen();

    await pickFilter(filter);
    await fireEvent.press(screen.getByLabelText('Agregar movimiento'));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/movement-form-modal', params: { type } });
  });

  it('shows only the movements of the picked filter', async () => {
    await services.movements.record({ name: 'Almuerzo', category: 'Comida', amount: 4500, type: 'expense', date: '2026-11-25' });
    await services.movements.record({ name: 'Pago', category: 'Sueldo', amount: 900000, type: 'income', date: '2026-11-25' });
    await renderScreen();
    expect(await screen.findByText('Almuerzo')).toBeTruthy();
    expect(screen.getByText('Pago')).toBeTruthy();

    await pickFilter('Ingresos');
    expect(screen.queryByText('Almuerzo')).toBeNull();
    expect(screen.getByText('Pago')).toBeTruthy();

    await pickFilter('Gastos');
    expect(screen.getByText('Almuerzo')).toBeTruthy();
    expect(screen.queryByText('Pago')).toBeNull();
  });

  it('offers to clear the filter only while one is on', async () => {
    await renderScreen();
    expect(screen.queryByLabelText('Quitar filtro')).toBeNull();

    await pickFilter('Ingresos');
    await fireEvent.press(screen.getByLabelText('Quitar filtro'));

    expect(screen.getByLabelText('Filtrar: Todos')).toBeTruthy();
  });

  it('says which kind is missing when a filter has nothing to show', async () => {
    await renderScreen();
    await screen.findByText('Aún no hay movimientos');

    await pickFilter('Ingresos');

    expect(screen.getByText('Aún no hay ingresos')).toBeTruthy();
  });

  it('shows and announces a spinner while the movements load', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    jest.spyOn(services.movements, 'list').mockReturnValue(new Promise<Movement[]>(() => {}));
    await renderScreen();
    expect(screen.getByLabelText('Cargando movimientos')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Cargando movimientos');
  });

  it('shows the empty state when there are no movements', async () => {
    await renderScreen();
    expect(await screen.findByText('Aún no hay movimientos')).toBeTruthy();
    expect(screen.getByText('Agrega uno.')).toBeTruthy();
  });

  it('shows an error with a retry that loads the movements again', async () => {
    let resolveRetry: (movements: Movement[]) => void = () => {};
    const retry = new Promise<Movement[]>((resolve) => {
      resolveRetry = resolve;
    });
    const list = jest.spyOn(services.movements, 'list').mockRejectedValueOnce(new Error('db locked')).mockReturnValueOnce(retry);
    await renderScreen();

    expect(await screen.findByText('No se pudieron cargar los movimientos.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Reintentar'));

    expect(await screen.findByLabelText('Cargando movimientos')).toBeTruthy();
    expect(screen.queryByText('No se pudieron cargar los movimientos.')).toBeNull();

    await act(async () => resolveRetry([]));
    expect(await screen.findByText('Aún no hay movimientos')).toBeTruthy();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('keeps the loaded movements below the error when a later refetch fails', async () => {
    const lunch: Movement = { id: 1, name: 'Almuerzo', category: 'Comida', amount: 4500, type: 'expense', date: '2026-11-25' };
    jest.spyOn(services.movements, 'list').mockResolvedValueOnce([lunch]).mockRejectedValueOnce(new Error('db locked'));
    await renderScreen();
    expect(await screen.findByText('Almuerzo')).toBeTruthy();

    await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.movements.all }));

    expect(await screen.findByText('No se pudieron cargar los movimientos.')).toBeTruthy();
    expect(screen.getByText('Almuerzo')).toBeTruthy();
  });
});
