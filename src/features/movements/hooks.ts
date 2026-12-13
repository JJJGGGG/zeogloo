import { queryKeys } from '@/hooks/queryKeys';
import { type NewMovement, type SaveResult, toSaveFailure } from './model';
import { useServices } from '@/hooks/services';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/** `data` is [] until the first load resolves; `isLoading` and `isPending` keep their usual meaning. */
export function useMovements() {
  const { movements } = useServices();
  const query = useQuery({ queryKey: queryKeys.movements.all, queryFn: () => movements.list() });
  return { ...query, data: query.data ?? [] };
}

/** mutateAsync resolves after the movement list is refetched, and rejects with the service's ZodError. */
export function useRecordMovement() {
  const { movements } = useServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => movements.record(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.movements.all }),
  });
}

/**
 * Recording from a movement card: `save` resolves with the result the card shows. `onSaved` doesn't run
 * if the screen was closed meanwhile. `saving` stays true after a save, so a second tap can't record twice.
 */
export function useRecordFromCard(onSaved: (movement: NewMovement) => void) {
  const record = useRecordMovement();

  const save = (input: NewMovement) =>
    new Promise<SaveResult>((resolve) => {
      // The callbacks given to mutate() don't run once the component is unmounted.
      record.mutate(input, {
        onSuccess: () => {
          resolve({ ok: true });
          onSaved(input);
        },
        onError: (error) => resolve(toSaveFailure(error)),
      });
    });

  return { save, saving: record.isPending || record.isSuccess };
}
