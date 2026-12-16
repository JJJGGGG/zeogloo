import { color, minTouchTarget } from '@/theme';
import { StyleSheet } from 'react-native';
import { SegmentedButtons } from 'react-native-paper';

type SegmentedControlProps<Value extends string> = {
  value: Value;
  options: readonly { value: Value; label: string }[];
  disabled?: boolean;
  /** Also runs when the selected segment is pressed again. */
  onChange: (value: Value) => void;
};

/** One choice out of a few, shown side by side. */
export function SegmentedControl<Value extends string>({ value, options, disabled, onChange }: SegmentedControlProps<Value>) {
  return (
    <SegmentedButtons
      value={value}
      // Paper types the picked value as a string; it is always one of the options'.
      onValueChange={(picked) => onChange(picked as Value)}
      // Selected segment uses the accent surface, not electric green (one green element per screen).
      theme={{ colors: { secondaryContainer: color.status.success.surface, onSecondaryContainer: color.text.primary } }}
      buttons={options.map((option) => ({
        value: option.value,
        label: option.label,
        accessibilityLabel: option.label,
        showSelectedCheck: true,
        disabled,
        style: styles.segment,
      }))}
    />
  );
}

const styles = StyleSheet.create({
  segment: { minHeight: minTouchTarget, justifyContent: 'center' },
});
