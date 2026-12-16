import { formatDate, fromIsoDate, latestDateWithDay, toIsoDate } from './dates';

describe('formatDate', () => {
  it('keeps the calendar day (no UTC shift)', () => {
    // new Date('2026-01-01') would be UTC midnight, i.e. Dec 31 in Chile.
    expect(formatDate('2026-01-01', 'es', { day: 'numeric' })).toBe('1');
    expect(formatDate('2026-12-31', 'es', { year: 'numeric' })).toBe('2026');
  });

  it('returns invalid input unchanged', () => {
    expect(formatDate('ayer', 'es')).toBe('ayer');
    expect(formatDate('', 'es')).toBe('');
  });
});

describe('fromIsoDate', () => {
  it('builds a local midnight date', () => {
    const date = fromIsoDate('2026-03-05');
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 5]);
  });

  it('throws on a string that is not year-month-day', () => {
    expect(() => fromIsoDate('2026-03')).toThrow('Invalid ISO date');
    expect(() => fromIsoDate('')).toThrow('Invalid ISO date');
  });
});

describe('latestDateWithDay', () => {
  it.each([
    ['today', 16, '2026-12-16', '2026-12-16'],
    ['earlier this month', 5, '2026-12-16', '2026-12-05'],
    ['last month when the day is still to come', 30, '2026-12-16', '2026-11-30'],
    ['a month long enough for the day', 31, '2026-12-16', '2026-10-31'],
    ['two months back across February', 30, '2026-03-29', '2026-01-30'],
    ['the year before', 20, '2027-01-10', '2026-12-20'],
  ])('finds %s', (_, day, today, expected) => {
    expect(toIsoDate(latestDateWithDay(day, fromIsoDate(today)))).toBe(expected);
  });
});
