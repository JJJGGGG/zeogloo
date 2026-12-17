import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { MoneyText } from '@/components/ui/money-text';
import type { MoneyDirection } from '@/domain/money';
import { useLanguageSetting } from '@/hooks/use-language-setting';
import { useMaskSetting } from '@/hooks/use-mask-setting';
import { color, radius, space } from '@/theme';
import { StyleSheet, View } from 'react-native';

type TotalCardProps = {
  label: string;
  direction: MoneyDirection;
  amount: number;
  /** The bar's length, as a percentage of the card's width. */
  share: number;
  /** Said instead of showing an empty bar. */
  emptyText: string;
};

/** One of the period's totals, with its bar. */
export function TotalCard({ label, direction, amount, share, emptyText }: TotalCardProps) {
  const { language } = useLanguageSetting();
  const { masked } = useMaskSetting();
  return (
    <Card radiusSize="lg" style={styles.card}>
      <View style={styles.heading}>
        <AppText variant="bodyStrong">{label}</AppText>
        <MoneyText amount={amount} direction={direction} language={language} masked={masked} />
      </View>
      {amount === 0 ? (
        <AppText variant="label" tone="secondary">
          {emptyText}
        </AppText>
      ) : (
        <View style={styles.track}>
          <View testID={`${direction}-bar`} style={[styles.fill, { width: `${share}%`, backgroundColor: color.money[direction] }]} />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[2] },
  heading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: space[2] },
  track: { height: space[3], borderRadius: radius.full, backgroundColor: color.surface.muted },
  fill: { height: space[3], borderRadius: radius.full },
});
