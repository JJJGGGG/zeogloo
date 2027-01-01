import { compareReports, formatComparison, intervalsOverlap, type Placement, type ReportCase } from './compare-report';

const make = (id: string, passed: number, extra: Partial<ReportCase> = {}): ReportCase => ({
  id,
  input: `input ${id}`,
  expect: { tool: 'addNewExpense' },
  passRate: passed / 3,
  results: [0, 1, 2].map((i) => ({ pass: i < passed })),
  ...extra,
});
const place = (feature: string, category: string): Placement => ({ feature, category });
const fallback = new Map([
  ['a', place('expense', 'stage')],
  ['b', place('expense', 'stage')],
  ['c', place('none', 'not-expense')],
]);

describe('intervalsOverlap', () => {
  it('is true when they share a value and false when they do not', () => {
    expect(intervalsOverlap({ low: 0.5, high: 0.7 }, { low: 0.7, high: 0.9 })).toBe(true);
    expect(intervalsOverlap({ low: 0.5, high: 0.6 }, { low: 0.7, high: 0.9 })).toBe(false);
  });
});

describe('compareReports', () => {
  it('leaves out a case whose input changed and lists it as changed', () => {
    const before = { cases: [make('a', 3), make('b', 3)] };
    const now = { cases: [make('a', 3), make('b', 1, { input: 'edited' })] };
    const result = compareReports(before, now, fallback);
    expect(result.shared).toBe(1);
    expect(result.total).toBe(2);
    expect(result.expectChanged).toEqual(['b']);
  });

  it('leaves out a case whose expected result changed', () => {
    const before = { cases: [make('a', 3), make('b', 3)] };
    const now = { cases: [make('a', 3), make('b', 1, { expect: { tool: 'other' } })] };
    const result = compareReports(before, now, fallback);
    expect(result.shared).toBe(1);
    expect(result.expectChanged).toEqual(['b']);
  });

  it('lists a case only the newer report has as added', () => {
    const result = compareReports({ cases: [make('a', 3)] }, { cases: [make('a', 3), make('new', 3)] }, fallback);
    expect(result.added).toEqual(['new']);
    expect(result.shared).toBe(1);
  });

  it('lists a shared case with no placement anywhere as unplaced, not removed', () => {
    const result = compareReports({ cases: [make('q', 3)] }, { cases: [make('q', 3)] }, fallback);
    expect(result.unplaced).toEqual(['q']);
    expect(result.removed).toEqual([]);
    expect(result.shared).toBe(0);
  });

  it('judges improved and regressed by pass rate when the runs differ, with no one-run mark', () => {
    const five = (id: string, passed: number) => ({ ...make(id, 0), passRate: passed / 5, results: [0, 1, 2, 3, 4].map((i) => ({ pass: i < passed })) });
    const result = compareReports({ cases: [make('a', 3)] }, { cases: [five('a', 4)] }, fallback);
    expect(result.regressed.map((c) => c.id)).toEqual(['a']);
    expect(result.improved).toEqual([]);
    expect(formatComparison(result)).not.toContain('~ expense/stage');
  });

  it('lists a removed case', () => {
    const result = compareReports({ cases: [make('a', 3), make('b', 3)] }, { cases: [make('a', 3)] }, fallback);
    expect(result.removed).toEqual(['b']);
  });

  it('lists improved and regressed cases with their runs', () => {
    const before = { cases: [make('a', 0), make('b', 3), make('c', 2)] };
    const now = { cases: [make('a', 3), make('b', 2), make('c', 2)] };
    const result = compareReports(before, now, fallback);
    expect(result.improved.map((c) => [c.id, c.before.passed, c.now.passed])).toEqual([['a', 0, 3]]);
    expect(result.regressed.map((c) => [c.id, c.before.passed, c.now.passed])).toEqual([['b', 3, 2]]);
  });

  it('places a moved case in its new category and records the move', () => {
    const before = { cases: [make('a', 3, { feature: 'expense', category: 'stage' })] };
    const now = { cases: [make('a', 3, { feature: 'expense', category: 'stress' })] };
    const result = compareReports(before, now, fallback);
    expect(result.moved).toEqual(['a']);
    expect(result.rows.map((r) => r.label)).toEqual(['expense', 'stress', 'TOTAL']);
  });

  it('takes the placement of older reports from the fallback', () => {
    const result = compareReports({ cases: [make('a', 3)] }, { cases: [make('a', 3)] }, fallback);
    expect(result.rows.map((r) => r.label)).toEqual(['expense', 'stage', 'TOTAL']);
  });

  it('marks overlapping intervals and not distant ones', () => {
    const many = (passed: number) => Array.from({ length: 30 }, (_, i) => make(`k${i}`, i < passed ? 3 : 0, { feature: 'expense', category: 'stage' }));
    const same = compareReports({ cases: many(29) }, { cases: many(30) }, fallback);
    expect(same.rows.at(-1)?.overlap).toBe(true);
    const far = compareReports({ cases: many(10) }, { cases: many(30) }, fallback);
    expect(far.rows.at(-1)?.overlap).toBe(false);
  });
});

describe('formatComparison', () => {
  const before = { cases: [make('a', 0), make('b', 3)] };
  const now = { cases: [make('a', 1), make('b', 0)] };

  it('prints the shared count, the intervals of the total and both lists with the one-run mark', () => {
    const text = formatComparison(compareReports(before, now, fallback));
    expect(text).toContain('2 shared of 2 cases');
    expect(text).toMatch(/TOTAL .*\(\d+–\d+\).*\(\d+–\d+\)/);
    expect(text).toContain('improved (1)');
    expect(text).toContain('~ expense/stage  a  0/3 → 1/3');
    expect(text).toContain('regressed (1)');
    expect(text).toContain('  expense/stage  b  3/3 → 0/3');
  });

  it('says so when no case is shared', () => {
    expect(formatComparison(compareReports({ cases: [make('a', 3)] }, { cases: [make('z', 3)] }, fallback))).toBe('No shared cases (0 of 1).');
  });
});
