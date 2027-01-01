import { categoryInText, chosenCategory, expectedCategory, routerPrompt } from './router';

const call = (args: string, name = 'route') => [{ type: 'function' as const, function: { name, arguments: args } }];

describe('expectedCategory', () => {
  it('is expense only for the expense cases', () => {
    expect(['expense', 'none', 'future'].map(expectedCategory)).toEqual(['expense', 'other', 'other']);
  });
});

describe('chosenCategory', () => {
  it.each(['expense', 'other'])('reads %s from the route call', (category) => {
    expect(chosenCategory(call(JSON.stringify({ category })))).toBe(category);
  });

  it.each([
    ['no call', undefined],
    ['another tool', call('{"category":"expense"}', 'addNewExpense')],
    ['an unknown category', call('{"category":"income"}')],
    ['broken arguments', call('{"category":')],
  ])('is null with %s', (_, calls) => {
    expect(chosenCategory(calls)).toBeNull();
  });
});

describe('routerPrompt', () => {
  it.each([
    ['tool', "- 'anótame un gasto' → expense (asks to record one, details can come later)"],
    ['word', "- 'anótame un gasto' → expense\n"],
    ['reason', "- 'anótame un gasto'\nReason: asks to record one, details can come later\nCategory: expense"],
  ] as const)('writes the examples as a %s answer', (format, example) => {
    expect(routerPrompt(format)).toContain(example);
  });
});

describe('categoryInText', () => {
  it.each(['expense', 'Reason: paid\nCategory: expense'])('reads the category that ends "%s"', (text) => {
    expect(categoryInText(text)).toBe('expense');
  });

  it.each(['', 'Reason: other', 'Reason: paid\nCategory: income'])('is null with "%s"', (text) => {
    expect(categoryInText(text)).toBeNull();
  });
});
