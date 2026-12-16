import { InlineBanner } from '@/components/ui/inline-banner';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { getTodayDate } from '@/utils/clock/today';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEditFromCard, useMovement, useRecordFromCard } from '../hooks';
import {
  editingCardState,
  emptyCardState,
  emptyMovement,
  type Movement,
  type MovementType,
  type NewMovement,
  toMovementType,
  withCardField,
} from '../model';
import { MovementFormCard } from './movement-form-card';
import { MovementTypeSwitch } from './movement-type-switch';

/** Closes the form after a save. Nothing visible is left then, so a screen reader is told. */
function useSavedThenDone(onDone: () => void) {
  const t = useT();
  return (saved: NewMovement) => {
    AccessibilityInfo.announceForAccessibility(t.confirmation.saved(saved.name));
    onDone();
  };
}

function NewMovementForm({ initialType, onDone }: { initialType: MovementType; onDone: () => void }) {
  const t = useT();
  const [today] = useState(getTodayDate);
  const [type, setType] = useState(initialType);
  const [card, setCard] = useState(() => emptyCardState(today));
  const { save, saving } = useRecordFromCard(useSavedThenDone(onDone));

  // The amount, name and date carry over; the category doesn't, as each type has its own.
  function changeType(next: MovementType) {
    if (next === type) return;
    setType(next);
    setCard((current) => withCardField(current, 'category', ''));
  }

  return (
    <>
      <MovementTypeSwitch value={type} disabled={saving} onChange={changeType} />
      <MovementFormCard
        values={emptyMovement(type, today)}
        card={card}
        saving={saving}
        cancelLabel={t.movements.cancel}
        onSave={save}
        onCancel={onDone}
        onCardChange={setCard}
      />
    </>
  );
}

function EditForm({ movement, onDone }: { movement: Movement; onDone: () => void }) {
  const t = useT();
  const [card, setCard] = useState(() => editingCardState(movement));
  const { save, saving } = useEditFromCard(movement.id, useSavedThenDone(onDone));
  return (
    <MovementFormCard
      values={movement}
      card={card}
      saving={saving}
      cancelLabel={t.movements.cancel}
      onSave={save}
      onCancel={onDone}
      onCardChange={setCard}
    />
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
  /** The movement to change; left out to record a new one. */
  editingId?: number;
  /** For a new movement, the type the switch starts on; anything but 'income' starts on expense. */
  initialType?: string;
  /** Runs after it is saved or the user cancels. */
  onDone: () => void;
};

/** Records a movement by hand, or changes a saved one, whose type stays as it is. */
export function MovementFormScreen({ editingId, initialType, onDone }: MovementFormScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[4] }]}>
      {editingId === undefined ? (
        <NewMovementForm initialType={toMovementType(initialType)} onDone={onDone} />
      ) : (
        <EditMovementForm id={editingId} onDone={onDone} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background.canvas },
  content: { padding: space[4], gap: space[3] },
});
