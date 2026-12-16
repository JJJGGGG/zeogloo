import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { MoneyText } from '@/components/ui/money-text';
import { useRecordBarInset } from '@/components/ui/screen';
import { formatDate } from '@/domain/dates';
import type { Language } from '@/domain/language';
import { useLanguageSetting } from '@/hooks/use-language-setting';
import { useMaskSetting } from '@/hooks/use-mask-setting';
import { categoryLabel, useT } from '@/i18n';
import { color, space } from '@/theme';
import { useState } from 'react';
import { SectionList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Menu } from 'react-native-paper';
import { groupByDate, type Movement } from '../model';
import { ADD_BUTTON_CLEARANCE } from './add-movement-button';
import { DeleteMovementDialog } from './delete-movement-dialog';

type MovementListProps = {
  movements: Movement[];
  /** What to say when there are none, which depends on what the list was asked to show. */
  emptyTitle: string;
  onEdit: (id: number) => void;
};

/** Above this font scale the amount stacks below the name. */
const STACK_FONT_SCALE = 1.5;

type MovementRowProps = {
  item: Movement;
  stacked: boolean;
  language: Language;
  masked: boolean;
  onEdit: (id: number) => void;
};

function MovementRow({ item, stacked, language, masked, onEdit }: MovementRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const t = useT();

  return (
    <View style={styles.row}>
      <View style={[styles.rowBody, stacked && styles.rowBodyStacked]}>
        <View style={styles.rowText}>
          <AppText variant="bodyStrong">{item.name}</AppText>
          <AppText variant="caption" tone="tertiary">
            {categoryLabel(t, item.category)}
          </AppText>
        </View>
        <MoneyText amount={item.amount} direction={item.type} language={language} masked={masked} />
      </View>
      <Menu
        visible={menuOpen}
        onDismiss={() => setMenuOpen(false)}
        anchor={
          <IconButton icon="dots-vertical" accessibilityLabel={t.movements.options(item.name)} onPress={() => setMenuOpen(true)} />
        }>
        <Menu.Item
          leadingIcon="pencil-outline"
          title={t.movements.edit}
          onPress={() => {
            setMenuOpen(false);
            onEdit(item.id);
          }}
        />
        <Menu.Item
          leadingIcon="delete-outline"
          title={t.movements.delete}
          onPress={() => {
            setMenuOpen(false);
            setConfirmingDelete(true);
          }}
        />
      </Menu>
      {confirmingDelete && <DeleteMovementDialog movement={item} onClose={() => setConfirmingDelete(false)} />}
    </View>
  );
}

export function MovementList({ movements, emptyTitle, onEdit }: MovementListProps) {
  const { language } = useLanguageSetting();
  const { masked } = useMaskSetting();
  const t = useT();
  const { fontScale } = useWindowDimensions();
  const recordBarInset = useRecordBarInset();
  const stacked = fontScale >= STACK_FONT_SCALE;

  // Movements arrive ordered by date desc, so grouping keeps that order.
  const sections = groupByDate(movements).map((day) => ({ title: day.date, data: day.movements }));

  if (movements.length === 0) {
    return (
      <EmptyState
        icon="receipt-text-outline"
        title={emptyTitle}
        description={t.movements.emptyBody}
      />
    );
  }

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => String(item.id)}
      stickySectionHeadersEnabled
      contentContainerStyle={{ paddingBottom: recordBarInset + space[4] + ADD_BUTTON_CLEARANCE }}
      renderSectionHeader={({ section }) => (
        <View style={styles.sectionHeader}>
          <AppText variant="label" tone="secondary" accessibilityRole="header">
            {formatDate(section.title, language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </AppText>
        </View>
      )}
      renderItem={({ item }) => (
        <MovementRow item={item} stacked={stacked} language={language} masked={masked} onEdit={onEdit} />
      )}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
    />
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    backgroundColor: color.background.canvas,
    paddingHorizontal: space[4],
    paddingTop: space[4],
    paddingBottom: space[2],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surface.default,
    paddingLeft: space[4],
    paddingRight: space[1],
    paddingVertical: space[1],
  },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2] },
  rowBodyStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: space[1] },
  rowText: { flex: 1, gap: 2 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: color.border.subtle, marginLeft: space[4] },
});
