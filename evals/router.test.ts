import { chosenCategory, expectedCategory } from './router';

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
