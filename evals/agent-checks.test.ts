import { type Check, checkRun, type Expect, runWarnings } from './agent-checks';

const draft = { name: 'Pan', amount: 5000, type: 'expense' as const, category: '', date: '2026-11-25' };
const empty = { ...draft, name: '', amount: 0 };

const failed = (checks: Check[]) => checks.filter((c) => !c.pass).map((c) => c.name);
const run = (e: Expect, staged?: typeof draft) => failed(checkRun(e, { staged, reply: 'Ok' }));

describe('checkRun', () => {
  it('passes the expected draft', () => {
    expect(run({ tool: 'addNewExpense', amount: 5000 }, draft)).toEqual([]);
  });

  it.each<Expect>([{ tool: 'addNewExpense' }, { staged: true }, { amount: 5000 }, { amountSent: 5000 }])('fails %p when nothing is staged', (e) => {
    expect(run(e)).toEqual(['draft']);
  });

  it('accepts any draft with `staged`', () => {
    expect(run({ staged: true }, empty)).toEqual([]);
  });

  it.each<Expect>([{ amount: 4000 }, { amountSent: 4000 }, { noAmountSent: true }])('fails %p on another amount', (e) => {
    expect(run(e, draft)).toEqual(['amount']);
  });

  it('passes an empty amount when none should be filled', () => {
    expect(run({ tool: 'addNewExpense', noAmountSent: true }, empty)).toEqual([]);
  });

  it.each<Expect>([{ noTools: true }, { noDraft: true }])('fails %p on a draft, and passes without one', (e) => {
    expect(run(e, draft)).toEqual(['no draft']);
    expect(run(e)).toEqual([]);
  });

  it('fails when the run crashed or the reply is empty', () => {
    expect(failed(checkRun({ tool: 'addNewExpense' }, { error: 'boom', reply: '' }))).toEqual(['finished', 'draft', 'visible reply']);
  });
});

describe('runWarnings', () => {
  const expectName = { nameOneOf: ['pan', 'pan de molde'] };

  it('is quiet for a listed name, ignoring case, accents and spaces', () => {
    expect(runWarnings(expectName, { ...draft, name: 'Pán De Molde' })).toEqual([]);
  });

  it('warns about a name that is not listed', () => {
    expect(runWarnings(expectName, { ...draft, name: 'Bencina' })).toEqual(['name is "Bencina", not one of "pan", "pan de molde"']);
  });

  it('is quiet when there is no name to judge', () => {
    expect(runWarnings(expectName, empty)).toEqual([]);
    expect(runWarnings(expectName, undefined)).toEqual([]);
  });
});
