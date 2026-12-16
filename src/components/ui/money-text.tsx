import type { Language } from '@/domain/language';
import { formatMoney, type MoneyDirection } from '@/domain/money';
import { useT } from '@/i18n';
import { color, space, type } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

type MoneyTextProps = {
  /** Positive; `direction` gives the sign. */
  amount: number;
  direction: MoneyDirection;
  language: Language;
  /** Hides the figure behind dots (the mask setting); the direction still shows. */
  masked: boolean;
  size?: 'amount' | 'display';
};

/** The sign of each direction; the minus is the true minus sign. */
export const MONEY_SIGN = { income: '+', expense: '−' } as const;
/** The arrow that stands for each direction, wherever income and expenses are told apart. */
export const MONEY_ICON = { income: 'arrow-up-left', expense: 'arrow-down-right' } as const;

export function MoneyText({ amount, direction, language, masked, size = 'amount' }: MoneyTextProps) {
  const t = useT();
  const SPOKEN = { income: t.money.income, expense: t.money.expense };
  const HIDDEN = { income: t.money.hiddenIncome, expense: t.money.hiddenExpense };
  const formatted = formatMoney(amount, language);
  const tint = color.money[direction];

  return (
    <View
      accessible
      accessibilityLabel={masked ? HIDDEN[direction] : `${SPOKEN[direction]} ${formatted}`}
      style={styles.row}>
      <MaterialCommunityIcons name={MONEY_ICON[direction]} size={size === 'display' ? 28 : 16} color={tint} />
      <Text style={[type[size], { color: tint }]}>
        {MONEY_SIGN[direction]}
        {masked ? '••••' : formatted}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
});
