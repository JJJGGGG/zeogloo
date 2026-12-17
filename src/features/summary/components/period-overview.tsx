import { AppText } from '@/components/ui/app-text';
import { InlineBanner } from '@/components/ui/inline-banner';
import { LoadingState } from '@/components/ui/loading-state';
import { MoneyText } from '@/components/ui/money-text';
import { formatDate } from '@/domain/dates';
import type { Language } from '@/domain/language';
import { useLanguageSetting } from '@/hooks/use-language-setting';
import { useMaskSetting } from '@/hooks/use-mask-setting';
import { useT } from '@/i18n';
import { space } from '@/theme';
import { StyleSheet, View } from 'react-native';
import { usePeriodSummary } from '../hooks';
import { barShares, type PeriodProgress } from '../model';
import { TotalCard } from './total-card';

const shortDate = (iso: string, language: Language) => formatDate(iso, language, { day: 'numeric', month: 'short' });

/** The period's dates, what is left of its income, and both totals on one scale. */
export function PeriodOverview({ payday }: { payday: number }) {
  const t = useT();
  const { language } = useLanguageSetting();
  const { masked } = useMaskSetting();
  const { data, isError, refetch } = usePeriodSummary(payday);

  const errorBanner = (
    <InlineBanner tone="danger" message={t.summary.loadError} actionLabel={t.summary.retry} onAction={() => void refetch()} />
  );
  // Without data the error replaces the screen; if a later refetch fails, the loaded totals stay below it.
  if (!data) return isError ? errorBanner : <LoadingState label={t.summary.loading} />;

  const shares = barShares(data);
  return (
    <View style={styles.root}>
      {isError && errorBanner}
      <PeriodDates period={data.period} language={language} />
      <View>
        <AppText variant="label" tone="secondary">
          {t.summary.leftThisPeriod}
        </AppText>
        <MoneyText amount={data.left} language={language} masked={masked} size="display" />
        <AppText variant="label">
          {data.spentPercent === null ? t.summary.noIncome : t.summary.spentShare(data.spentPercent)}
        </AppText>
      </View>
      <TotalCard
        label={t.summary.income}
        direction="income"
        amount={data.income}
        share={shares.income}
        // The line above already says there is no income.
        emptyText={t.summary.nothingYet}
      />
      <TotalCard
        label={t.summary.spending}
        direction="expense"
        amount={data.spending}
        share={shares.spending}
        emptyText={t.summary.noSpending}
      />
    </View>
  );
}

function PeriodDates({ period, language }: { period: PeriodProgress; language: Language }) {
  const t = useT();
  return (
    <AppText variant="label" tone="secondary" style={styles.dates}>
      {`${shortDate(period.start, language)} – ${shortDate(period.end, language)} · ${t.summary.dayOf(period.day, period.dayCount)}`}
    </AppText>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  // More air than between the cards: the dates head the whole screen.
  dates: { marginBottom: space[2] },
});
