import { ServicesContext } from '@/hooks/services';
import { SettingsProviders } from '@/test/providers';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import type { Movement } from '../model';
import { createFakeMovementRepository } from '../repository.fake';
import { createMovementService } from '../service';
import { DeleteMovementDialog } from './delete-movement-dialog';

const lunch: Movement = { id: 1, name: 'Almuerzo', amount: 4500, type: 'expense', category: 'Comida', date: '2026-11-25' };

let queryClient: QueryClient;

beforeEach(async () => {
  await (Storage as any).clear();
});

// An uncleared QueryClient keeps timers alive and Jest never exits.
afterEach(() => {
  queryClient.clear();
  jest.restoreAllMocks();
});

async function renderDialog(movement: Movement = lunch) {
  const service = createMovementService({ movements: createFakeMovementRepository([movement]) });
  const onClose = jest.fn();
  queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ServicesContext.Provider value={{ movements: service, summary: { periodSummary: jest.fn() } }}>
        <SettingsProviders>
          <PaperProvider>{children}</PaperProvider>
        </SettingsProviders>
      </ServicesContext.Provider>
    </QueryClientProvider>
  );
  await render(<DeleteMovementDialog movement={movement} onClose={onClose} />, { wrapper });
  return { service, onClose };
}

describe('DeleteMovementDialog', () => {
  it('names the movement and deletes nothing on cancel', async () => {
    const { service, onClose } = await renderDialog();
    expect(screen.getByText('Almuerzo se eliminará. No se puede deshacer.')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Cancelar'));

    expect(onClose).toHaveBeenCalled();
    expect(await service.list()).toEqual([lunch]);
  });

  it.each([
    ['expense', '¿Eliminar gasto?'],
    ['income', '¿Eliminar ingreso?'],
  ] as const)('asks about an %s as %p', async (type, title) => {
    await renderDialog({ ...lunch, type });
    expect(screen.getByText(title)).toBeTruthy();
  });

  it('deletes on confirm, says so and closes', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { service, onClose } = await renderDialog();

    await fireEvent.press(screen.getByLabelText('Eliminar'));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(announce).toHaveBeenCalledWith('Eliminado: Almuerzo');
    expect(await service.list()).toEqual([]);
  });

  it('cannot be cancelled while the delete runs', async () => {
    const { service, onClose } = await renderDialog();
    const remove = jest.spyOn(service, 'delete').mockReturnValue(new Promise<void>(() => {}));

    // press() waits for the handler, and this delete never settles, so only an act around it is awaited: that lets
    // the press's own act() finish before waitFor() turns the act environment off.
    await act(() => {
      void fireEvent.press(screen.getByLabelText('Eliminar'));
    });
    await waitFor(() => expect(remove).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByLabelText('Cancelar').props.accessibilityState).toMatchObject({ disabled: true }));
    await fireEvent.press(screen.getByLabelText('Cancelar'));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays open and says so when the delete fails', async () => {
    const { service, onClose } = await renderDialog();
    jest.spyOn(service, 'delete').mockRejectedValueOnce(new Error('disk full'));

    await fireEvent.press(screen.getByLabelText('Eliminar'));

    expect(await screen.findByText('No se pudo eliminar. Intenta de nuevo.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
