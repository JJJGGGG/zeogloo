import { queryKeys } from '@/hooks/queryKeys';
import { type Movement, type NewMovement, type SaveResult, toSaveFailure } from './model';
import { useServices } from '@/hooks/services';
import { type QueryClient, useMutation, type UseMutationResult, useQuery, useQueryClient } from '@tanstack/react-query';

/** Every query that reads movements: the list and the summaries computed from it. */
function invalidateMovementData(queryClient: QueryClient) {
  return Promise.all(
    [queryKeys.movements.all, queryKeys.summary.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

/** `data` is [] until the first load resolves; `isLoading` and `isPending` keep their usual meaning. */
export function useMovements() {
  const { movements } = useServices();
  const query = useQuery({ queryKey: queryKeys.movements.all, queryFn: () => movements.list() });
  return { ...query, data: query.data ?? [] };
}

/** One movement from the list, or undefined if it isn't there (or the list hasn't loaded). */
export function useMovement(id: number) {
  const { data, isLoading, isLoadingError } = useMovements();
  return { movement: data.find((movement) => movement.id === id), isLoading, isLoadingError };
}

/** mutateAsync resolves after the movement list is refetched, and rejects with the service's ZodError. */
export function useRecordMovement() {
  const { movements } = useServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => movements.record(input),
    onSuccess: () => invalidateMovementData(queryClient),
  });
}

/** Like useRecordMovement, for a change to the movement with that id. */
export function useEditMovement(id: number) {
  const { movements } = useServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => movements.edit(id, input),
    onSuccess: () => invalidateMovementData(queryClient),
  });
}

/** mutateAsync resolves after the movement list is refetched. */
export function useDeleteMovement() {
  const { movements } = useServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => movements.delete(id),
    onSuccess: () => invalidateMovementData(queryClient),
  });
}

type CardMutation = Pick<UseMutationResult<Movement, Error, unknown>, 'mutate' | 'isPending' | 'isSuccess'>;

/**
 * A mutation as a movement card's save: `save` resolves with the result the card shows. `onSaved` doesn't run
 * if the screen was closed meanwhile. `saving` stays true after a save, so a second tap can't save twice.
 */
function useCardSave(mutation: CardMutation, onSaved: (movement: NewMovement) => void) {
  const save = (input: NewMovement) =>
    new Promise<SaveResult>((resolve) => {
      // The callbacks given to mutate() don't run once the component is unmounted.
      mutation.mutate(input, {
        onSuccess: () => {
          resolve({ ok: true });
          onSaved(input);
        },
        onError: (error) => resolve(toSaveFailure(error)),
      });
    });

  return { save, saving: mutation.isPending || mutation.isSuccess };
}

export function useRecordFromCard(onSaved: (movement: NewMovement) => void) {
  return useCardSave(useRecordMovement(), onSaved);
}

export function useEditFromCard(id: number, onSaved: (movement: NewMovement) => void) {
  return useCardSave(useEditMovement(id), onSaved);
}
