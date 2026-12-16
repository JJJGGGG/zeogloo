// Public API. Everything outside this feature imports from here (pure code may import model.ts).
export type { PeriodSummary } from './model';
export type { SummaryService } from './service';
export { usePeriodSummary } from './hooks';
export { BalanceView } from './components/balance-view';

// For src/container.ts only
export { createSummaryService } from './service';
