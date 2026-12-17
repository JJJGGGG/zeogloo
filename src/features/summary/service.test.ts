import { createSummaryService } from './service';

describe('periodSummary', () => {
  it('sums the movements of the period that holds today', async () => {
    const base = { id: 1, name: 'Algo', category: 'Otros' };
    const service = createSummaryService({
      movements: {
        list: async () => [
          { ...base, type: 'income', amount: 900000, date: '2026-11-30' },
          { ...base, type: 'expense', amount: 90000, date: '2026-12-16' },
          { ...base, type: 'expense', amount: 7000, date: '2026-11-29' },
        ],
      },
    });

    expect(await service.periodSummary(30, '2026-12-16')).toEqual({
      period: { start: '2026-11-30', end: '2026-12-29', day: 17, dayCount: 30 },
      income: 900000,
      spending: 90000,
      left: 810000,
      spentPercent: 10,
    });
  });
});
