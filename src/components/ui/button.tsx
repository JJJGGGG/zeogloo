import { color, minTouchTarget, radius, space, type } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

/** `floating` has rounder corners and a dark ring, for an action that sits over the content. */
type Variant = 'primary' | 'secondary' | 'tertiary' | 'destructive' | 'floating';

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: ComponentProps<typeof MaterialCommunityIcons>['name'];
  /** An icon after the label, such as the arrow of a button that opens a menu. */
  trailingIcon?: ComponentProps<typeof MaterialCommunityIcons>['name'];
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  /** What a screen reader says, when the visible label is too short to say it alone. */
  accessibilityLabel?: string;
};

const fg: Record<Variant, string> = {
  primary: color.text.onAccent,
  secondary: color.text.primary,
  tertiary: color.text.accent,
  destructive: color.status.danger.text,
  floating: color.text.primary,
};

const pressedFill: Record<Variant, string> = {
  primary: color.action.primaryPressed,
  secondary: color.surface.muted,
  tertiary: color.surface.muted,
  destructive: color.surface.muted,
  floating: color.surface.muted,
};

export function Button(props: ButtonProps) {
  const { label, onPress, variant = 'primary', icon, trailingIcon, disabled, loading, accessibilityHint, accessibilityLabel = label } = props;
  const inactive = disabled || loading;
  const textColor = inactive ? color.text.tertiary : fg[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && { backgroundColor: pressedFill[variant] },
        inactive && variant !== 'tertiary' && styles.disabled,
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : (
          icon && <MaterialCommunityIcons name={icon} size={18} color={textColor} />
        )}
        <Text style={[type.label, { color: textColor }]}>{label}</Text>
        {trailingIcon && <MaterialCommunityIcons name={trailingIcon} size={18} color={textColor} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouchTarget,
    minWidth: minTouchTarget,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primary: { backgroundColor: color.action.primary },
  secondary: { borderWidth: 1, borderColor: color.border.strong },
  tertiary: {},
  destructive: { borderWidth: 1, borderColor: color.border.strong },
  floating: {
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: color.border.emphasis,
    backgroundColor: color.surface.default,
  },
  disabled: { backgroundColor: color.surface.muted, borderColor: color.surface.muted },
  content: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
