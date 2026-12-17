import type { Language } from '@/domain/language';
import { formatMoney, type MoneyDirection } from '@/domain/money';
import { type Messages, useT } from '@/i18n';
import { color, space, type } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

type MoneyTextProps = {
  /** Positive when `direction` gives the sign; without a direction it may be negative. */
  amount: number;
  /** Left out for an amount that is neither income nor expense, such as what is left: no arrow and no money color. */
  direction?: MoneyDirection;
  language: Language;
  /** Hides the figure behind dots (the mask setting); the sign and direction still show. */
  masked: boolean;
  size?: 'amount' | 'display';
};

/** The sign of each direction; the minus is the true minus sign. */
export const MONEY_SIGN = { income: '+', expense: '−' } as const;
/** The arrow that stands for each direction, wherever income and expenses are told apart. */
export const MONEY_ICON = { income: 'arrow-up-left', expense: 'arrow-down-right' } as const;

/** How an income or expense looks and is read out. */
function directedLook(direction: MoneyDirection, formatted: string, t: Messages) {
  const spoken = { income: t.money.income, expense: t.money.expense };
  return {
    icon: MONEY_ICON[direction],
    sign: MONEY_SIGN[direction],
    tint: color.money[direction],
    spoken: `${spoken[direction]} ${formatted}`,
    hidden: { income: t.money.hiddenIncome, expense: t.money.hiddenExpense }[direction],
  };
}

/** How an amount without a direction looks and is read out: only a negative one carries a sign. */
function plainLook(negative: boolean, formatted: string, t: Messages) {
  return {
    icon: undefined,
    sign: negative ? MONEY_SIGN.expense : '',
    tint: color.text.primary,
    spoken: negative ? `${t.money.minus} ${formatted}` : formatted,
    hidden: negative ? t.money.hiddenNegative : t.money.hidden,
  };
}

export function MoneyText({ amount, direction, language, masked, size = 'amount' }: MoneyTextProps) {
  const t = useT();
  const formatted = formatMoney(Math.abs(amount), language);
  const look = direction ? directedLook(direction, formatted, t) : plainLook(amount < 0, formatted, t);

  return (
    <View accessible accessibilityLabel={masked ? look.hidden : look.spoken} style={styles.row}>
      {look.icon && <MaterialCommunityIcons name={look.icon} size={size === 'display' ? 28 : 16} color={look.tint} />}
      <Text style={[type[size], { color: look.tint }]}>
        {look.sign}
        {masked ? '••••' : formatted}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
});
