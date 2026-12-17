import { ServicesContext } from '@/hooks/services';
import { getTodayDate } from '@/utils/clock/today';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { usePeriodSummary } from './hooks';

let mockFocus: () => void = () => {};
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      useEffect(effect);
    },
  };
});
jest.mock('@/utils/clock/today', () => ({ getTodayDate: jest.fn() }));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });

// An uncleared QueryClient keeps timers alive and Jest never exits.
afterEach(() => {
  queryClient.clear();
  jest.restoreAllMocks();
});

function setup() {
  jest.mocked(getTodayDate).mockReturnValue('2026-12-16');
  const periodSummary = jest.fn(async () => ({}));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ServicesContext.Provider value={{ summary: { periodSummary } } as any}>{children}</ServicesContext.Provider>
    </QueryClientProvider>
  );
  return { wrapper, periodSummary };
}

it('asks for the summary of the new day when the app comes back on another one', async () => {
  const listeners: ((state: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
  });
  const { wrapper, periodSummary } = setup();
  await renderHook(() => usePeriodSummary(30), { wrapper });
  await waitFor(() => expect(periodSummary).toHaveBeenCalledWith(30, '2026-12-16'));

  jest.mocked(getTodayDate).mockReturnValue('2026-12-17');
  await act(async () => listeners.at(-1)?.('active'));

  await waitFor(() => expect(periodSummary).toHaveBeenCalledWith(30, '2026-12-17'));
});

it('asks for the summary of the new day when the screen gets focus on another one', async () => {
  const { wrapper, periodSummary } = setup();
  await renderHook(() => usePeriodSummary(30), { wrapper });
  await waitFor(() => expect(periodSummary).toHaveBeenCalledWith(30, '2026-12-16'));

  jest.mocked(getTodayDate).mockReturnValue('2026-12-17');
  await act(async () => mockFocus());

  await waitFor(() => expect(periodSummary).toHaveBeenCalledWith(30, '2026-12-17'));
});
