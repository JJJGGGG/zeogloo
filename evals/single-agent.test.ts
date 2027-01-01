import { casesFor, singleAgent } from './single-agent';

const cases = [
  { id: 'bread', feature: 'expense' },
  { id: 'milk', feature: 'expense' },
  { id: 'hello', feature: 'none' },
];

describe('singleAgent', () => {
  it('finds the expense agent', () => {
    expect(singleAgent('expense').feature).toBe('expense');
  });

  it.each([undefined, 'income', 'toString'])('refuses %p, naming the agents there are', (name) => {
    expect(() => singleAgent(name)).toThrow('--agent must be one of expense');
  });
});

describe('casesFor', () => {
  it("keeps only the agent's feature", () => {
    expect(casesFor(singleAgent('expense'), cases).map((c) => c.id)).toEqual(['bread', 'milk']);
  });

  it('keeps only the ids asked for, within the feature', () => {
    expect(casesFor(singleAgent('expense'), cases, ['milk', 'hello']).map((c) => c.id)).toEqual(['milk']);
  });
});
