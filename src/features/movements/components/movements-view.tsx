import { InlineBanner } from '@/components/ui/inline-banner';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';
import { useMovements } from '../hooks';
import { MovementList } from './movement-list';

function LoadingState({ label }: { label: string }) {
  // The spinner has no text a live region could read, so the loading state is announced once.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(label);
  }, [label]);

  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={color.text.accent} accessibilityLabel={label} />
    </View>
  );
}

/**
 * The movement list with its loading and error states. If the first load fails there is nothing
 * to show, so the error replaces the list; if a later refetch fails, the loaded rows stay below it.
 */
export function MovementsView({ onEdit }: { onEdit: (id: number) => void }) {
  const t = useT();
  const { data, isLoading, isLoadingError, isRefetchError, refetch } = useMovements();
  const errorBanner = (
    <View style={styles.banner}>
      <InlineBanner tone="danger" message={t.movements.loadError} actionLabel={t.movements.retry} onAction={() => void refetch()} />
    </View>
  );

  // A retry with no data loaded resets the query to pending, so isLoading covers it too.
  if (isLoading) return <LoadingState label={t.movements.loading} />;

  if (isLoadingError) return errorBanner;

  return (
    <View style={styles.root}>
      {isRefetchError && errorBanner}
      <MovementList movements={data} onEdit={onEdit} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  banner: { padding: space[4] },
});
