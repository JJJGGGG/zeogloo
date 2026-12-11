import { formatDate, fromIsoDate } from './dates';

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
