import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { useT } from '@/i18n';
import { minTouchTarget, space } from '@/theme';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Menu } from 'react-native-paper';
import { MOVEMENT_FILTERS, type MovementFilter } from '../model';

type MovementFilterMenuProps = {
  value: MovementFilter;
  onChange: (filter: MovementFilter) => void;
};

/** A button naming what the list shows, which opens the choices; while filtered, another one goes back to all. */
export function MovementFilterMenu({ value, onChange }: MovementFilterMenuProps) {
  const t = useT();
  const [open, setOpen] = useState(false);

  function pick(filter: MovementFilter) {
    setOpen(false);
    onChange(filter);
    AccessibilityInfo.announceForAccessibility(t.movements.filterBy(t.movements.filters[filter]));
  }

  return (
    <View style={styles.row}>
      <Menu
        visible={open}
        onDismiss={() => setOpen(false)}
        anchorPosition="bottom"
        overlayAccessibilityLabel={t.movements.closeMenu}
        anchor={
          <Button
            variant="secondary"
            icon="filter-variant"
            trailingIcon="menu-down"
            label={t.movements.filters[value]}
            accessibilityLabel={t.movements.filterBy(t.movements.filters[value])}
            onPress={() => setOpen(true)}
          />
        }>
        {MOVEMENT_FILTERS.map((filter) => (
          <Menu.Item
            key={filter}
            leadingIcon={filter === value ? 'check' : undefined}
            title={t.movements.filters[filter]}
            accessibilityLabel={t.movements.filters[filter]}
            accessibilityState={{ checked: filter === value }}
            onPress={() => pick(filter)}
            // Paper caps the text and fixes the height; the item has to grow with the system font size.
            titleMaxFontSizeMultiplier={0}
            style={styles.item}
          />
        ))}
      </Menu>
      {value !== 'all' && <IconButton icon="close" accessibilityLabel={t.movements.clearFilter} onPress={() => pick('all')} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  item: { height: 'auto', minHeight: minTouchTarget },
});
