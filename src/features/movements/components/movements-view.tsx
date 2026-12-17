import { InlineBanner } from '@/components/ui/inline-banner';
import { LoadingState } from '@/components/ui/loading-state';
import { useT } from '@/i18n';
import { space } from '@/theme';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMovements } from '../hooks';
import { filterMovements, type MovementFilter, type MovementType, toMovementType } from '../model';
import { AddMovementButton } from './add-movement-button';
import { MovementFilterMenu } from './movement-filter-menu';
import { MovementList } from './movement-list';

/**
 * The filtered movement list with its loading and error states. If the first load fails there is nothing
 * to show, so the error replaces the list; if a later refetch fails, the loaded rows stay below it.
 */
function FilteredMovements({ filter, onEdit }: { filter: MovementFilter; onEdit: (id: number) => void }) {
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
    <View style={styles.fill}>
      {isRefetchError && errorBanner}
      {/* The key starts each filter's list at the top. */}
      <MovementList key={filter} movements={filterMovements(data, filter)} emptyTitle={t.movements.emptyTitle[filter]} onEdit={onEdit} />
    </View>
  );
}

type MovementsViewProps = {
  onEdit: (id: number) => void;
  /** The add button was pressed; the type is the one the filter shows, or expense when it shows all. */
  onAdd: (type: MovementType) => void;
};

/** The movements with their filter and add button. The filter isn't saved: it starts on all. */
export function MovementsView({ onEdit, onAdd }: MovementsViewProps) {
  const [filter, setFilter] = useState<MovementFilter>('all');

  return (
    <View style={styles.fill}>
      <View style={styles.filters}>
        <MovementFilterMenu value={filter} onChange={setFilter} />
      </View>
      <FilteredMovements filter={filter} onEdit={onEdit} />
      <AddMovementButton onPress={() => onAdd(toMovementType(filter))} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  filters: { paddingHorizontal: space[4], paddingTop: space[3] },
  banner: { padding: space[4] },
});
