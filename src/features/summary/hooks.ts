import { queryKeys } from '@/hooks/queryKeys';
import { useServices } from '@/hooks/services';
import { getTodayDate } from '@/utils/clock/today';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useState } from 'react';
import { AppState } from 'react-native';

/** Today's date, read again when the screen gets focus or the app comes back, so a new day isn't missed. */
function useToday(): string {
  const [today, setToday] = useState(getTodayDate);
  useFocusEffect(() => {
    const refresh = () => setToday(getTodayDate());
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  });
  return today;
}

/** The current pay period's summary. */
export function usePeriodSummary(payday: number) {
  const { summary } = useServices();
  const today = useToday();
  return useQuery({
    queryKey: [...queryKeys.summary.all, payday, today],
    queryFn: () => summary.periodSummary(payday, today),
  });
}
