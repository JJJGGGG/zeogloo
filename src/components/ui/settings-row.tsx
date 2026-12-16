import { AppText } from '@/components/ui/app-text';
import { color, radius, space } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet } from 'react-native';

type SettingsRowProps = {
  label: string;
  /** The current value, or what the row leads to. */
  value: string;
  onPress: () => void;
};

/** A settings entry, pressable as a whole. */
export function SettingsRow({ label, value, onPress }: SettingsRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: color.surface.muted }]}>
      <AppText variant="bodyStrong" style={styles.label}>
        {label}
      </AppText>
      <AppText variant="label" tone="secondary">
        {value}
      </AppText>
      <MaterialCommunityIcons name="chevron-right" size={22} color={color.text.secondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: 64,
    padding: space[4],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.subtle,
    backgroundColor: color.surface.default,
  },
  label: { flex: 1 },
});
