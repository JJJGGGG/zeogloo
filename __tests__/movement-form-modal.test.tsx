// Recording an expense by hand, through the modal's route entry, against the real service and an in-memory db.
// Lives outside src/app/ because expo-router would load a test file there as a route.
import MovementFormModal from '@/app/(app)/movement-form-modal';
import { createServices, type Services } from '@/container';
import { createQueryClient } from '@/hooks/QueryProvider';
import { ServicesContext } from '@/hooks/services';
import { SettingsProviders } from '@/test/providers';
import { createTestDb } from '@/test/testDb';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

const mockBack = jest.fn();
let mockParams: { id?: string; type?: string } = {};
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack }),
}));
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
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

let services: Services;
let queryClient: QueryClient;

// Only Date is faked, so "today" is 2026-11-25 wherever the code reads the clock; timers stay real.
const REAL_TIMERS = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate',
  'nextTick', 'queueMicrotask', 'hrtime', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback'] as const;

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 10, 25, 12), doNotFake: [...REAL_TIMERS] });
  mockBack.mockClear();
  mockParams = {};
  await (Storage as any).clear();
  services = createServices(await createTestDb());
  queryClient = createQueryClient();
});

// Cached queries hold gc timers that keep a single-file Jest run from exiting.
afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ServicesContext.Provider value={services}>
        <SettingsProviders>{children}</SettingsProviders>
      </ServicesContext.Provider>
    </QueryClientProvider>
  );
}

async function fillIn(name: string, amount: string) {
  const view = await render(<MovementFormModal />, { wrapper: Wrapper });
  const [amountInput, nameInput] = screen.getAllByDisplayValue('');
  await fireEvent.changeText(amountInput!, amount);
  await fireEvent.changeText(nameInput!, name);
  await fireEvent.press(screen.getByLabelText('Comida'));
  return view;
}

describe('Movement form modal', () => {
  it('saves the typed expense dated today, says so and closes', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await fillIn('Almuerzo', '4500');

    await fireEvent.press(screen.getByLabelText('Guardar'));

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(announce).toHaveBeenCalledWith('Guardado: Almuerzo');
    expect(await services.movements.list()).toEqual([
      { id: 1, name: 'Almuerzo', amount: 4500, type: 'expense', category: 'Comida', date: '2026-11-25' },
    ]);
  });

  it('saves an income after switching to it, keeping what was typed and asking for its category', async () => {
    await fillIn('Sueldo de noviembre', '900000');
    await fireEvent.press(screen.getByLabelText(/^Fecha: /));
    await fireEvent.press(screen.getByLabelText('mock-pick-date'));

    await fireEvent.press(screen.getByLabelText('Ingreso'));

    expect(screen.getByLabelText('Guardar').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByLabelText('Sueldo'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(await services.movements.list()).toEqual([
      { id: 1, name: 'Sueldo de noviembre', amount: 900000, type: 'income', category: 'Sueldo', date: '2026-11-20' },
    ]);
  });

  it('starts on income when the route asks for it', async () => {
    mockParams = { type: 'income' };
    await render(<MovementFormModal />, { wrapper: Wrapper });

    expect(screen.getByLabelText('Sueldo')).toBeTruthy();
    expect(screen.queryByLabelText('Comida')).toBeNull();
  });

  it('keeps the category when the selected type is pressed again', async () => {
    await fillIn('Almuerzo', '4500');

    await fireEvent.press(screen.getByLabelText('Gasto'));

    expect(screen.getByLabelText('Guardar').props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('marks the invalid fields and saves nothing', async () => {
    await fillIn('P', '4500');

    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(await screen.findByText('El nombre debe tener al menos 2 caracteres.')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
    expect(await services.movements.list()).toEqual([]);
  });

  it('says the save failed and stays open', async () => {
    jest.spyOn(services.movements, 'record').mockRejectedValueOnce(new Error('disk full'));
    await fillIn('Almuerzo', '4500');

    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(await screen.findByText('No se pudo guardar. Intenta de nuevo.')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('does not go back again when a save finishes after the screen is closed', async () => {
    let finishSave: () => void = () => {};
    const record = jest.spyOn(services.movements, 'record').mockReturnValue(
      new Promise((resolve) => {
        finishSave = () => resolve({ id: 1, name: 'Almuerzo', amount: 4500, type: 'expense', category: 'Comida', date: '2026-11-25' });
      }),
    );
    const view = await fillIn('Almuerzo', '4500');
    // press() waits for the handler, and this save stays pending until finishSave(), so only an act around it is awaited: that lets
    // the press's own act() finish before waitFor() turns the act environment off.
    await act(() => {
      void fireEvent.press(screen.getByLabelText('Guardar'));
    });
    await waitFor(() => expect(record).toHaveBeenCalled());

    await view.unmount();
    await act(async () => finishSave());

    expect(mockBack).not.toHaveBeenCalled();
  });

  it('closes without saving on cancel', async () => {
    await fillIn('Almuerzo', '4500');

    await fireEvent.press(screen.getByLabelText('Cancelar'));

    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(await services.movements.list()).toEqual([]);
  });
});

describe('Movement form modal, editing', () => {
  const lunch = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: 'Comida', date: '2026-11-20' };

  async function openSaved() {
    const saved = await services.movements.record(lunch);
    mockParams = { id: String(saved.id) };
    await render(<MovementFormModal />, { wrapper: Wrapper });
    return saved;
  }

  it('shows the saved values, amount included when amounts are hidden, and saves the changes', async () => {
    await (Storage as any).setItem('mask-amounts', 'true');
    const saved = await openSaved();

    await fireEvent.changeText(await screen.findByDisplayValue('4.500'), '8000');
    await fireEvent.changeText(screen.getByDisplayValue('Almuerzo'), 'Cena');
    await fireEvent.press(screen.getByLabelText('Guardar'));

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(await services.movements.list()).toEqual([{ ...saved, name: 'Cena', amount: 8000 }]);
  });

  it('offers no type switch, and edits an income with its own categories', async () => {
    const saved = await services.movements.record({ ...lunch, type: 'income', category: 'Sueldo' });
    mockParams = { id: String(saved.id) };
    await render(<MovementFormModal />, { wrapper: Wrapper });

    await fireEvent.press(await screen.findByLabelText('Venta'));
    expect(screen.queryByLabelText('Ingreso')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Guardar'));

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(await services.movements.list()).toEqual([{ ...saved, category: 'Venta' }]);
  });

  it('leaves the movement as it was on cancel', async () => {
    const saved = await openSaved();

    await fireEvent.changeText(await screen.findByDisplayValue('Almuerzo'), 'Cena');
    await fireEvent.press(screen.getByLabelText('Cancelar'));

    expect(await services.movements.list()).toEqual([saved]);
  });

  it('shows the other movement when the id changes while the form is open', async () => {
    const first = await services.movements.record(lunch);
    const second = await services.movements.record({ ...lunch, name: 'Cine' });
    mockParams = { id: String(first.id) };
    const view = await render(<MovementFormModal />, { wrapper: Wrapper });
    expect(await screen.findByDisplayValue('Almuerzo')).toBeTruthy();

    mockParams = { id: String(second.id) };
    await view.rerender(<MovementFormModal />);
    await fireEvent.press(screen.getByLabelText('Guardar'));

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(await services.movements.list()).toEqual([second, first]);
  });

  it('says so when the movement no longer exists', async () => {
    mockParams = { id: '99' };
    await render(<MovementFormModal />, { wrapper: Wrapper });

    expect(await screen.findByText('Ese movimiento ya no existe.')).toBeTruthy();
  });
});
