import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';
import { color, minTouchTarget, radius, space } from '@/theme';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Dialog, Portal } from 'react-native-paper';

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
// Six, not a week's seven: on a narrow phone a seventh column would make the days smaller than a touch target.
const COLUMNS = 6;

type PaydayPickerProps = {
  payday: number | null;
  onPick: (day: number) => void;
  /** Runs when the picker is done, whether or not a day was picked. */
  onClose: () => void;
};

/**
 * A dialog with the days of the month, without a calendar: a payday is the same day every month.
 * Pressing a day only selects it, so a slip of the finger isn't saved before it is confirmed.
 */
export function PaydayPicker({ payday, onPick, onClose }: PaydayPickerProps) {
  const t = useT();

  const [selected, setSelected] = useState(payday);

  function confirm() {
    if (selected === null) return;
    onClose();
    onPick(selected);
  }

  return (
    <Portal>
      <Dialog visible onDismiss={onClose} style={styles.dialog}>
        <Dialog.Title>{t.settings.payday}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <View style={styles.days} accessibilityRole="radiogroup">
            {DAYS.map((day) => (
              // The portal mounts above the app's providers, so what is inside it can't call useT().
              <Day
                key={day}
                day={day}
                label={t.settings.paydayValue(day)}
                selected={day === selected}
                onPress={() => setSelected(day)}
              />
            ))}
          </View>
          <AppText variant="caption" tone="secondary" style={styles.note}>
            {t.settings.paydayShortMonths}
          </AppText>
        </Dialog.Content>
        <Dialog.Actions>
          {/* Paper spaces its actions through a style prop that our Button doesn't take, so the row does it. */}
          <View style={styles.actions}>
            <Button variant="tertiary" label={t.movements.cancel} onPress={onClose} />
            <Button variant="secondary" label={t.confirmation.save} onPress={confirm} disabled={selected === null} />
          </View>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

type DayProps = { day: number; label: string; selected: boolean; onPress: () => void };

function Day({ day, label, selected, onPress }: DayProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.day, selected && styles.selected, pressed && { backgroundColor: color.surface.muted }]}>
      <AppText variant={selected ? 'bodyStrong' : 'body'}>{day}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Narrower margins than Paper's, so six days keep a full touch size on a 360dp screen.
  dialog: { marginHorizontal: space[4] },
  content: { paddingHorizontal: space[3], gap: space[2] },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  day: {
    width: `${100 / COLUMNS}%`,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: color.surface.default,
  },
  // A border as well as the fill, so the selected day doesn't stand out by color alone.
  selected: { borderColor: color.text.accent, backgroundColor: color.status.success.surface },
  note: { paddingHorizontal: space[3] },
  actions: { flexDirection: 'row', gap: space[2] },
});
