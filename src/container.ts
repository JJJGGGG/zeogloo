import type { Db } from './db/types';
import { createMovementRepository, createMovementService } from './features/movements';
import { createSummaryService } from './features/summary';

/** Composition root: each feature adds its repository and service here. */
export function createServices(db: Db) {
  const movements = createMovementService({ movements: createMovementRepository(db) });
  return {
    movements,
    summary: createSummaryService({ movements }),
  };
}

export type Services = ReturnType<typeof createServices>;
