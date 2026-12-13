// Public API. Everything outside this feature imports from here (pure code may import model.ts).
export {
  ALLOWED_CATEGORIES,
  type CardState,
  type Movement,
  type MovementFieldErrors,
  type MovementType,
  type NewMovement,
  type SaveResult,
  toSaveFailure,
} from './model';
export type { MovementService } from './service';
export { useMovements, useRecordMovement } from './hooks';
export { AddMovementButton } from './components/add-movement-button';
export { MovementFormCard } from './components/movement-form-card';
export { MovementFormScreen } from './components/movement-form-screen';
export { MovementsView } from './components/movements-view';

// For src/container.ts only
export { createMovementRepository } from './repository';
export { createMovementService } from './service';
