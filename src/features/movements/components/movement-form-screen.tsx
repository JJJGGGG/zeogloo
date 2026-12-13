import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { getTodayDate } from '@/utils/clock/today';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRecordFromCard } from '../hooks';
import { emptyCardState, emptyExpense } from '../model';
import { MovementFormCard } from './movement-form-card';

/** Records an expense by hand. `onDone` runs after it is saved or the user cancels. */
export function MovementFormScreen({ onDone }: { onDone: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [today] = useState(getTodayDate);
  const [card, setCard] = useState(() => emptyCardState(today));
  const { save, saving } = useRecordFromCard((saved) => {
    // The screen closes on success, so nothing visible is left for a screen reader to announce.
    AccessibilityInfo.announceForAccessibility(t.confirmation.saved(saved.name));
    onDone();
  });

  return (
    <ScrollView
      style={styles.root}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[4] }]}>
      <MovementFormCard
        values={emptyExpense(today)}
        card={card}
        saving={saving}
        cancelLabel={t.movements.cancel}
        onSave={save}
        onCancel={onDone}
        onCardChange={setCard}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background.canvas },
  content: { padding: space[4] },
});
