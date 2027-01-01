import {
  formatScoreTable,
  goalMark,
  inputExpectHash,
  placementHash,
  scoreRows,
  wilsonInterval, median
} from './agent-report';

describe('wilsonInterval', () => {
  it('is centered near the share and narrows as cases grow', () => {
    const few = wilsonInterval(0.9, 10);
    const many = wilsonInterval(0.9, 100);
    expect(many.high - many.low).toBeLessThan(few.high - few.low);
    expect(few.low).toBeLessThan(0.9);
    expect(few.high).toBeGreaterThan(0.9);
  });

  it('stays inside 0 and 1', () => {
    expect(wilsonInterval(1, 5).high).toBe(1);
    expect(wilsonInterval(0, 5).low).toBe(0);
  });

  it('puts a spotless row above 95% from 21 cases at the 70% level, not from 20', () => {
    expect(goalMark(wilsonInterval(1, 21))).toBe('✓');
    expect(goalMark(wilsonInterval(1, 20))).toBe('~');
  });
});

describe('goalMark', () => {
  it('is ✗ when the interval is entirely below 95%', () => {
    expect(goalMark({ low: 0.6, high: 0.9 })).toBe('✗');
  });
  it('is ~ when 95% is inside', () => {
    expect(goalMark({ low: 0.9, high: 0.99 })).toBe('~');
  });
});

describe('scoreRows', () => {
  const cases = [
    { feature: 'expense', category: 'stage', passRate: 1 },
    { feature: 'expense', category: 'stage', passRate: 2 / 3 },
    { feature: 'expense', category: 'missing-data', passRate: 0 },
    { feature: 'none', category: 'not-expense', passRate: 1 },
  ];

  it('lists each feature, its categories and a total, counting cases', () => {
    const rows = scoreRows(cases);
    expect(rows.map((r) => `${r.indent ? '  ' : ''}${r.label}:${r.cases}`)).toEqual([
      'expense:3',
      '  stage:2',
      '  missing-data:1',
      'none:1',
      '  not-expense:1',
      'TOTAL:4',
    ]);
  });

  it('marks features and the total against the goal, but not categories', () => {
    expect(scoreRows(cases).map((r) => `${r.label}:${r.mark ?? 'none'}`)).toEqual([
      'expense:✗',
      'stage:none',
      'missing-data:none',
      'none:~',
      'not-expense:none',
      'TOTAL:✗',
    ]);
  });

  it('uses the mean pass rate of the cases as accuracy', () => {
    expect(scoreRows(cases)[1]?.accuracy).toBeCloseTo((1 + 2 / 3) / 2);
  });

  it('has no rows without cases', () => {
    expect(scoreRows([])).toEqual([]);
  });
});

describe('formatScoreTable', () => {
  it('prints the level, a row per line and the legend', () => {
    const table = formatScoreTable(scoreRows([{ feature: 'expense', category: 'stage', passRate: 1 }]));
    expect(table).toContain('interval: 70%');
    expect(table).toContain('TOTAL');
    expect(table).toContain('goal 95%: ✓ interval above   ~ 95% inside   ✗ interval below');
  });

  it('prints a mark on feature rows and none on category rows', () => {
    const lines = formatScoreTable(scoreRows([{ feature: 'expense', category: 'stage', passRate: 1 }])).split('\n');

    expect(lines.find((l) => l.startsWith('expense'))).toMatch(/~$/);
    expect(lines.find((l) => l.startsWith('  stage'))).toMatch(/\d$/);
  });
});

describe('case hashes', () => {
  const base = { input: 'gasté 9 mil', expect: { tool: 'addNewExpense', amount: 9000 } };

  it('ignores key order in expect', () => {
    expect(inputExpectHash(base)).toBe(inputExpectHash({ input: base.input, expect: { amount: 9000, tool: 'addNewExpense' } }));
  });

  it('treats an undefined field like a missing one', () => {
    expect(inputExpectHash({ input: base.input, expect: { tool: 'addNewExpense', noTools: undefined } })).toBe(
      inputExpectHash({ input: base.input, expect: { tool: 'addNewExpense' } }),
    );
  });

  it('changes when the input or the expected result changes', () => {
    expect(inputExpectHash({ ...base, input: 'gasté 8 mil' })).not.toBe(inputExpectHash(base));
    expect(inputExpectHash({ ...base, expect: { ...base.expect, amount: 8000 } })).not.toBe(inputExpectHash(base));
  });

  it('tells apart cases placed in another feature or category', () => {
    expect(placementHash({ feature: 'expense', category: 'stage' })).not.toBe(placementHash({ feature: 'expense', category: 'stress' }));
  });
});

describe('median', () => {
  it.each([
    [[], 0],
    [[3, 1, 2], 2],
    [[4, 1, 3, 2], 2.5],
  ])('of %j is %d', (values, expected) => {
    expect(median(values)).toBe(expected);
  });
});
