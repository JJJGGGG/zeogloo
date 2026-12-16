import { InlineBanner } from '@/components/ui/inline-banner';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { getTodayDate } from '@/utils/clock/today';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEditFromCard, useMovement, useRecordFromCard } from '../hooks';
import {
  type CardState,
  editingCardState,
  emptyCardState,
  emptyMovement,
  type Movement,
  type NewMovement,
  type SaveResult,
} from '../model';
import { MovementFormCard } from './movement-form-card';

/** Closes the form after a save. Nothing visible is left then, so a screen reader is told. */
function useSavedThenDone(onDone: () => void) {
  const t = useT();
  return (saved: NewMovement) => {
    AccessibilityInfo.announceForAccessibility(t.confirmation.saved(saved.name));
    onDone();
  };
}

type ManualCardProps = {
  values: NewMovement;
  initialCard: () => CardState;
  onSave: (input: NewMovement) => Promise<SaveResult>;
  saving: boolean;
  onCancel: () => void;
};

/** The movement card as filled in by hand: it holds the card's state and words its cancel button. */
function ManualCard({ initialCard, ...props }: ManualCardProps) {
  const t = useT();
  const [card, setCard] = useState(initialCard);
  return <MovementFormCard {...props} card={card} cancelLabel={t.movements.cancel} onCardChange={setCard} />;
}

function NewExpenseForm({ onDone }: { onDone: () => void }) {
  const [today] = useState(getTodayDate);
  const { save, saving } = useRecordFromCard(useSavedThenDone(onDone));
  return (
    <ManualCard
      values={emptyMovement('expense', today)}
      initialCard={() => emptyCardState(today)}
      onSave={save}
      saving={saving}
      onCancel={onDone}
    />
  );
}

function EditForm({ movement, onDone }: { movement: Movement; onDone: () => void }) {
  const { save, saving } = useEditFromCard(movement.id, useSavedThenDone(onDone));
  return (
    <ManualCard values={movement} initialCard={() => editingCardState(movement)} onSave={save} saving={saving} onCancel={onDone} />
  );
}

function EditMovementForm({ id, onDone }: { id: number; onDone: () => void }) {
  const t = useT();
  const { movement, isLoading, isLoadingError } = useMovement(id);

  if (isLoading) return null;
  if (!movement) return <InlineBanner tone="danger" message={isLoadingError ? t.movements.loadError : t.movements.notFound} />;
  // If the id changes while the form is open, the key keeps one movement's values from being saved over another.
  return <EditForm key={movement.id} movement={movement} onDone={onDone} />;
}

type MovementFormScreenProps = {
  /** The movement to change; left out to record a new expense. */
  editingId?: number;
  /** Runs after it is saved or the user cancels. */
  onDone: () => void;
};

/** Records an expense by hand, or changes a saved movement. */
export function MovementFormScreen({ editingId, onDone }: MovementFormScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[4] }]}>
      {editingId === undefined ? <NewExpenseForm onDone={onDone} /> : <EditMovementForm id={editingId} onDone={onDone} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background.canvas },
  content: { padding: space[4] },
});
