import { type CardState, MovementFormCard, type SaveResult } from '@/features/movements';
import { useT } from '@/i18n';
import type { Draft, DraftValues } from '../model';
import { DraftOutcome } from './draft-outcome';

type ConfirmationCardProps = {
  draft: Draft;
  onConfirm: (values: DraftValues) => Promise<SaveResult>;
  onDiscard: () => void;
  onCardChange: (change: (card: CardState) => CardState) => void;
};

/** The agent's draft on the movement card, collapsed to its outcome once saved or discarded. */
export function ConfirmationCard({ draft, onConfirm, onDiscard, onCardChange }: ConfirmationCardProps) {
  const t = useT();
  if (draft.status === 'saved' || draft.status === 'discarded') return <DraftOutcome draft={draft} />;

  return (
    <MovementFormCard
      heading={{ title: t.confirmation.title, subtitle: t.confirmation.notSavedYet }}
      values={draft.values}
      card={draft.card}
      saving={draft.status === 'saving'}
      cancelLabel={t.confirmation.discard}
      onSave={onConfirm}
      onCancel={onDiscard}
      onCardChange={onCardChange}
    />
  );
}
