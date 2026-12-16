import type { Movement } from '@/features/movements/model';

/** The time between two paydays. Both ends are YYYY-MM-DD and belong to the period. */
export type PayPeriod = { start: string; end: string };

/** Where today falls in its pay period: `day` counts from 1 to `dayCount`. */
export type PeriodProgress = PayPeriod & { day: number; dayCount: number };

export type PeriodTotals = { income: number; spending: number };

/** What the Balance screen shows of the current period. */
export type PeriodSummary = PeriodTotals & {
  period: PeriodProgress;
  /** Negative when spending is above income. */
  left: number;
  /** Spending as a whole percentage of income, or null without income. */
  spentPercent: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Days are counted in UTC, where each one lasts 24 hours: local time skips or repeats an hour when the clocks change.
const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (utc: number) => new Date(utc).toISOString().slice(0, 10);
const daysBetween = (from: number, to: number) => Math.round((to - from) / DAY_MS);

/** The payday of a month (`month` counts from 0 and may overflow the year): its last day if it is too short. */
function paydayOf(year: number, month: number, payday: number): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(payday, lastDay));
}

/** The pay period that holds `today`, from a payday to the day before the next one. */
export function payPeriod(payday: number, today: string): PeriodProgress {
  const now = toUtc(today);
  const year = new Date(now).getUTCFullYear();
  const month = new Date(now).getUTCMonth();
  const startMonth = now >= paydayOf(year, month, payday) ? month : month - 1;
  const start = paydayOf(year, startMonth, payday);
  const nextStart = paydayOf(year, startMonth + 1, payday);
  return {
    start: toIso(start),
    end: toIso(nextStart - DAY_MS),
    day: daysBetween(start, now) + 1,
    dayCount: daysBetween(start, nextStart),
  };
}

/** The income and spending dated inside the period. */
export function periodTotals(movements: Movement[], { start, end }: PayPeriod): PeriodTotals {
  const totals = { expense: 0, income: 0 };
  for (const { date, type, amount } of movements) {
    if (date >= start && date <= end) totals[type] += amount;
  }
  return { income: totals.income, spending: totals.expense };
}

export function summarizePeriod(movements: Movement[], period: PeriodProgress): PeriodSummary {
  const { income, spending } = periodTotals(movements, period);
  return {
    period,
    income,
    spending,
    left: income - spending,
    spentPercent: income > 0 ? Math.round((spending / income) * 100) : null,
  };
}

/** The length of each total's bar as a percentage of the longer one, so both are on one scale. */
export function barShares({ income, spending }: PeriodTotals): PeriodTotals {
  const longest = Math.max(income, spending);
  const share = (total: number) => (longest === 0 ? 0 : (total / longest) * 100);
  return { income: share(income), spending: share(spending) };
}
