import { categoryInText, expectedCategory, routerPrompt } from './router';

describe('expectedCategory', () => {
  it('is expense only for the expense cases', () => {
    expect(['expense', 'none', 'future'].map(expectedCategory)).toEqual(['expense', 'other', 'other']);
  });
});

describe('routerPrompt', () => {
  it.each([
    ['word', "- 'anótame un gasto' → gasto\n"],
    ['reason', "- 'anótame un gasto'\nRazón: pide anotarlo, los detalles vienen después\nCategoría: gasto"],
  ] as const)('writes the examples as a %s answer', (format, example) => {
    expect(routerPrompt(format)).toContain(example);
  });
});

describe('categoryInText', () => {
  it.each([
    ['gasto', 'expense'],
    ['Razón: pagó\nCategoría: gasto', 'expense'],
    ['Razón: un saludo\nCategoría: otro', 'other'],
  ])('reads the category that ends "%s"', (text, category) => {
    expect(categoryInText(text)).toBe(category);
  });

  it.each(['', 'Razón: otro', 'Razón: pagó\nCategoría: ingreso'])('is null with "%s"', (text) => {
    expect(categoryInText(text)).toBeNull();
  });
});
