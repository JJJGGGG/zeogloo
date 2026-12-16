import type { MovementService } from '@/features/movements';
import { payPeriod, type PeriodSummary, summarizePeriod } from './model';

type Deps = { movements: Pick<MovementService, 'list'> };

export function createSummaryService({ movements }: Deps) {
  return {
    /** The pay period that holds `today`, with its totals. */
    periodSummary: async (payday: number, today: string): Promise<PeriodSummary> =>
      summarizePeriod(await movements.list(), payPeriod(payday, today)),
  };
}

export type SummaryService = ReturnType<typeof createSummaryService>;
