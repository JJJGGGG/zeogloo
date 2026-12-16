import { queryKeys } from '@/hooks/queryKeys';
import { ServicesContext } from '@/hooks/services';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ZodError } from 'zod';
import { useDeleteMovement, useEditMovement, useMovement, useMovements, useRecordMovement } from './hooks';
import type { Movement } from './model';
import type { MovementRepository } from './repository';
import { createFakeMovementRepository } from './repository.fake';
import { createMovementService } from './service';

const expense = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: 'Comida', date: '2026-11-25' };

/** A repository whose list stays pending until the test resolves it, so "before the first load" is deterministic. */
function withPendingList() {
  let resolveList: (movements: Movement[]) => void = () => {};
  const pending = new Promise<Movement[]>((resolve) => {
    resolveList = resolve;
  });
  const repository: MovementRepository = { ...createFakeMovementRepository(), list: () => pending };
  return { repository, resolveList };
}

let queryClient: QueryClient;

// An uncleared QueryClient keeps timers alive and Jest never exits.
afterEach(() => {
  queryClient.clear();
});

function setup(repository: MovementRepository = createFakeMovementRepository()) {
  const services = { movements: createMovementService({ movements: repository }), summary: { periodSummary: jest.fn() } };
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>
    </QueryClientProvider>
  );
  return { wrapper, invalidate };
}

describe('useMovements', () => {
  it('returns [] until the first load resolves, then the movements', async () => {
    const { repository, resolveList } = withPendingList();
    const { wrapper } = setup(repository);
    const { result } = await renderHook(() => useMovements(), { wrapper });
    expect(result.current.data).toEqual([]);

    await act(async () => resolveList([{ id: 1, ...expense }]));
    await waitFor(() => expect(result.current.data).toEqual([{ id: 1, ...expense }]));
  });

  it('is loading until the first load resolves', async () => {
    const { repository, resolveList } = withPendingList();
    const { wrapper } = setup(repository);
    const { result } = await renderHook(() => useMovements(), { wrapper });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isPending).toBe(true);

    await act(async () => resolveList([]));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(result.current.isPending).toBe(false));
  });
});

describe('useRecordMovement', () => {
  it('saves the movement and refreshes the movement list and the summaries before resolving', async () => {
    const { wrapper, invalidate } = setup();
    const { result } = await renderHook(() => ({ list: useMovements(), record: useRecordMovement() }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toEqual([]));

    let saved: Movement | undefined;
    let cached: unknown;
    await act(async () => {
      saved = await result.current.record.mutateAsync(expense);
      cached = queryClient.getQueryData(queryKeys.movements.all);
    });

    expect(saved).toEqual({ id: 1, ...expense });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.movements.all });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.summary.all });
    expect(cached).toEqual([saved]);
  });

  it('rejects with the ZodError of invalid input', async () => {
    const { wrapper, invalidate } = setup();
    const { result } = await renderHook(() => useRecordMovement(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ ...expense, name: 'P' })).rejects.toBeInstanceOf(ZodError);
    });
    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe('useEditMovement', () => {
  const saved = { id: 1, ...expense };

  it('saves the change and refreshes the movement list and the summaries before resolving', async () => {
    const { wrapper, invalidate } = setup(createFakeMovementRepository([saved]));
    const { result } = await renderHook(() => ({ list: useMovements(), edit: useEditMovement(1) }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toEqual([saved]));

    let cached: unknown;
    await act(async () => {
      await result.current.edit.mutateAsync({ ...expense, name: 'Cena' });
      cached = queryClient.getQueryData(queryKeys.movements.all);
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.movements.all });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.summary.all });
    expect(cached).toEqual([{ ...saved, name: 'Cena' }]);
  });

  it('rejects with the ZodError of invalid input', async () => {
    const { wrapper, invalidate } = setup(createFakeMovementRepository([saved]));
    const { result } = await renderHook(() => useEditMovement(1), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ ...expense, name: 'P' })).rejects.toBeInstanceOf(ZodError);
    });
    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe('useMovement', () => {
  it.each([
    [1, { id: 1, ...expense }],
    [2, undefined],
  ])('returns the movement with id %p, if there is one', async (id, expected) => {
    const { wrapper } = setup(createFakeMovementRepository([{ id: 1, ...expense }]));
    const { result } = await renderHook(() => useMovement(id), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.movement).toEqual(expected);
  });
});

describe('useDeleteMovement', () => {
  it('deletes the movement and refreshes the movement list and the summaries before resolving', async () => {
    const { wrapper, invalidate } = setup(createFakeMovementRepository([{ id: 1, ...expense }]));
    const { result } = await renderHook(() => ({ list: useMovements(), remove: useDeleteMovement() }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toHaveLength(1));

    let cached: unknown;
    await act(async () => {
      await result.current.remove.mutateAsync(1);
      cached = queryClient.getQueryData(queryKeys.movements.all);
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.movements.all });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.summary.all });
    expect(cached).toEqual([]);
  });
});
