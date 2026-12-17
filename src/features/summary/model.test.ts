import type { Movement } from '@/features/movements/model';
import { barShares, payPeriod, periodTotals, summarizePeriod } from './model';

const movement = (type: Movement['type'], amount: number, date: string): Movement => ({
  id: amount,
  name: 'Algo',
  category: 'Otros',
  type,
  amount,
  date,
});

describe('payPeriod', () => {
  it.each([
    { when: 'before this month’s payday', payday: 30, today: '2026-12-16', expected: { start: '2026-11-30', end: '2026-12-29', day: 17, dayCount: 30 } },
    { when: 'on payday', payday: 30, today: '2026-12-30', expected: { start: '2026-12-30', end: '2027-01-29', day: 1, dayCount: 31 } },
    { when: 'on the last day', payday: 30, today: '2026-12-29', expected: { start: '2026-11-30', end: '2026-12-29', day: 30, dayCount: 30 } },
    { when: 'across the year', payday: 25, today: '2027-01-03', expected: { start: '2026-12-25', end: '2027-01-24', day: 10, dayCount: 31 } },
    { when: 'payday 31 in a short month', payday: 31, today: '2026-11-30', expected: { start: '2026-11-30', end: '2026-12-30', day: 1, dayCount: 31 } },
    { when: 'payday 30 in February', payday: 30, today: '2027-02-28', expected: { start: '2027-02-28', end: '2027-03-29', day: 1, dayCount: 30 } },
    { when: 'payday 29 in a leap February', payday: 29, today: '2028-02-29', expected: { start: '2028-02-29', end: '2028-03-28', day: 1, dayCount: 29 } },
    { when: 'payday 31 in February', payday: 31, today: '2027-02-28', expected: { start: '2027-02-28', end: '2027-03-30', day: 1, dayCount: 31 } },
    { when: 'payday 31 in a leap February', payday: 31, today: '2028-02-29', expected: { start: '2028-02-29', end: '2028-03-30', day: 1, dayCount: 31 } },
    { when: 'payday 1', payday: 1, today: '2026-12-16', expected: { start: '2026-12-01', end: '2026-12-31', day: 16, dayCount: 31 } },
    // Chile moves its clocks on the first Saturday of April and of September.
    { when: 'across a clock change', payday: 1, today: '2027-04-10', expected: { start: '2027-04-01', end: '2027-04-30', day: 10, dayCount: 30 } },
  ])('finds the period $when', ({ payday, today, expected }) => {
    expect(payPeriod(payday, today)).toEqual(expected);
  });
});

describe('payPeriod over several years', () => {
  const dayAfter = (iso: string) => new Date(Date.parse(iso) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  it.each([29, 30, 31])('keeps the periods of payday %d back to back', (payday) => {
    // Three years from here hold short months, a leap February and the turns of the year.
    let period = payPeriod(payday, '2027-01-31');
    for (let count = 0; count < 36; count++) {
      const next = payPeriod(payday, dayAfter(period.end));
      expect(next).toMatchObject({ start: dayAfter(period.end), day: 1 });
      expect(payPeriod(payday, period.end)).toMatchObject({ start: period.start, day: period.dayCount });
      period = next;
    }
  });
});

describe('periodTotals', () => {
  const period = { start: '2026-11-30', end: '2026-12-29' };

  it('adds each type, with both ends inside and everything else outside', () => {
    const movements = [
      movement('expense', 1, '2026-11-29'),
      movement('expense', 10, '2026-11-30'),
      movement('expense', 100, '2026-12-29'),
      movement('expense', 1000, '2026-12-30'),
      movement('income', 5000, '2026-12-01'),
    ];

    expect(periodTotals(movements, period)).toEqual({ income: 5000, spending: 110 });
  });

  it('is zero without movements', () => {
    expect(periodTotals([], period)).toEqual({ income: 0, spending: 0 });
  });
});

describe('summarizePeriod', () => {
  const period = payPeriod(30, '2026-12-16');
  const summarize = (income: number, spending: number) =>
    summarizePeriod(
      [movement('income', income, '2026-12-01'), movement('expense', spending, '2026-12-02')],
      period,
    );

  it('gives what is left and the share of income spent', () => {
    expect(summarize(900000, 342000)).toEqual({ period, income: 900000, spending: 342000, left: 558000, spentPercent: 38 });
  });

  it('goes negative and above 100% when spending is above income', () => {
    expect(summarize(200000, 300000)).toMatchObject({ left: -100000, spentPercent: 150 });
  });

  it('has no percentage without income', () => {
    expect(summarize(0, 5000)).toMatchObject({ left: -5000, spentPercent: null });
  });
});

describe('barShares', () => {
  it.each([
    { income: 800, spending: 200, expected: { income: 100, spending: 25 } },
    { income: 200, spending: 800, expected: { income: 25, spending: 100 } },
    { income: 0, spending: 800, expected: { income: 0, spending: 100 } },
    { income: 0, spending: 0, expected: { income: 0, spending: 0 } },
  ])('puts $income and $spending on one scale', ({ income, spending, expected }) => {
    expect(barShares({ income, spending })).toEqual(expected);
  });
});
