import { color, minTouchTarget, type } from '@/theme';
import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { SegmentedButtons } from 'react-native-paper';

type SegmentOption<Value extends string> = {
  value: Value;
  label: string;
  /** Stays on the segment whether or not it is selected, in place of the check. */
  icon?: ComponentProps<typeof MaterialCommunityIcons>['name'];
  /** The colors of this segment when selected, for a choice whose colors mean something. */
  tone?: { text: string; surface: string };
};

type SegmentedControlProps<Value extends string> = {
  value: Value;
  options: readonly SegmentOption<Value>[];
  disabled?: boolean;
  /** Also runs when the selected segment is pressed again. */
  onChange: (value: Value) => void;
};

/** How the selected segment stands out: a heavier label and border as well as its colors, so it never relies on color. */
function selectedLook(tone: { text: string; surface: string }) {
  return {
    checkedColor: tone.text,
    labelStyle: type.bodyStrong,
    style: [styles.segment, styles.selected, { backgroundColor: tone.surface, borderColor: tone.text }],
  };
}

/** One choice out of a few, shown side by side. */
export function SegmentedControl<Value extends string>({ value, options, disabled, onChange }: SegmentedControlProps<Value>) {
  return (
    <SegmentedButtons
      value={value}
      // Paper types the picked value as a string; it is always one of the options'.
      onValueChange={(picked) => onChange(picked as Value)}
      // By default the selected segment uses the accent surface, not electric green (one green element per screen);
      // an option's tone overrides it.
      theme={{ colors: { secondaryContainer: color.status.success.surface, onSecondaryContainer: color.text.primary } }}
      buttons={options.map((option) => ({
        value: option.value,
        testID: option.value,
        label: option.label,
        accessibilityLabel: option.label,
        icon: option.icon,
        showSelectedCheck: !option.icon,
        disabled,
        style: styles.segment,
        ...(option.tone && option.value === value && selectedLook(option.tone)),
      }))}
    />
  );
}

const styles = StyleSheet.create({
  segment: { minHeight: minTouchTarget, justifyContent: 'center' },
  // Paper zeroes the end border of all but the last segment, and an edge's own width wins over borderWidth.
  selected: { borderWidth: 2, borderEndWidth: 2 },
});
