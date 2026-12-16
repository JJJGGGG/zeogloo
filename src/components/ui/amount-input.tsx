import { AppText } from '@/components/ui/app-text';
import { MONEY_ICON, MONEY_SIGN } from '@/components/ui/money-text';
import type { Language } from '@/domain/language';
import { currencyPrefix, formatNumber, type MoneyDirection } from '@/domain/money';
import { color, minTouchTarget, space, type } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type ComponentRef, useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type AmountInputProps = {
  /** The digits typed so far, with no separators. */
  value: string;
  /** Gives the sign, arrow and color. */
  direction: MoneyDirection;
  language: Language;
  label: string;
  accessibilityLabel: string;
  invalid: boolean;
  autoFocus: boolean;
  /** Gets the field's text as typed, separators included. */
  onChangeText: (typed: string) => void;
  onBlur: () => void;
};

// Room for 12 digits and their separators; more than that can't be shown exactly.
const MAX_LENGTH = 15;

/** An amount typed at the size it is read, with its sign, arrow and color; the underline and pencil show it can be edited. */
export function AmountInput(props: AmountInputProps) {
  const { value, direction, language, label, accessibilityLabel, invalid, autoFocus, onChangeText, onBlur } = props;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const tint = color.money[direction];
  const shown = value ? formatNumber(Number(value), language) : '';

  return (
    // A tap on the label, arrow, sign or pencil is a tap on the field, not one that leaves it.
    <Pressable accessible={false} onPress={() => input.current?.focus()}>
      <AppText variant="caption" tone="tertiary">
        {label}
      </AppText>
      <View style={[styles.row, { borderBottomColor: invalid ? color.status.danger.text : tint }]}>
        <MaterialCommunityIcons name={MONEY_ICON[direction]} size={28} color={tint} />
        <Text style={[type.display, { color: tint }]}>
          {MONEY_SIGN[direction]}
          {currencyPrefix(language)}
        </Text>
        <TextInput
          ref={input}
          value={shown}
          onChangeText={onChangeText}
          onBlur={onBlur}
          // The separators move as digits are typed, so the cursor stays at the end.
          selection={{ start: shown.length, end: shown.length }}
          keyboardType="number-pad"
          maxLength={MAX_LENGTH}
          autoFocus={autoFocus}
          accessibilityLabel={accessibilityLabel}
          placeholder="0"
          placeholderTextColor={color.text.tertiary}
          selectionColor={tint}
          style={[type.display, styles.input, { color: tint }]}
        />
        <MaterialCommunityIcons name="pencil-outline" size={18} color={color.text.secondary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: minTouchTarget, borderBottomWidth: 2 },
  input: { flex: 1, minHeight: minTouchTarget, padding: 0 },
});
