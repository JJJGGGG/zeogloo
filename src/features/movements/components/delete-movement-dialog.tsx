import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { InlineBanner } from '@/components/ui/inline-banner';
import { useT } from '@/i18n';
import { space } from '@/theme';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Dialog, Portal } from 'react-native-paper';
import { useDeleteMovement } from '../hooks';
import type { Movement } from '../model';

type DeleteMovementDialogProps = { movement: Movement; onClose: () => void };

/** Asks before deleting a movement. It stays open, saying so, if the delete fails. */
export function DeleteMovementDialog({ movement, onClose }: DeleteMovementDialogProps) {
  const t = useT();
  const remove = useDeleteMovement();
  const close = () => {
    if (!remove.isPending) onClose();
  };

  // mutateAsync, not mutate's callbacks: the refetched list unmounts this row before those would run.
  async function confirm() {
    try {
      await remove.mutateAsync(movement.id);
    } catch {
      // Shown from remove.isError; the error isn't logged, so no movement data reaches the logs.
      return;
    }
    AccessibilityInfo.announceForAccessibility(t.movements.deleted(movement.name));
    onClose();
  }

  return (
    <Portal>
      <Dialog visible onDismiss={close}>
        <Dialog.Title>{t.movements.deleteTitle[movement.type]}</Dialog.Title>
        <Dialog.Content>
          <AppText>{t.movements.deleteBody(movement.name)}</AppText>
          {remove.isError && <InlineBanner tone="danger" message={t.movements.deleteFailed} />}
        </Dialog.Content>
        <Dialog.Actions>
          {/* Paper spaces its actions through a style prop that our Button doesn't take, so the row does it. */}
          <View style={styles.actions}>
            <Button variant="tertiary" label={t.movements.cancel} onPress={close} disabled={remove.isPending} />
            <Button variant="destructive" label={t.movements.delete} onPress={confirm} loading={remove.isPending} />
          </View>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space[2] },
});
