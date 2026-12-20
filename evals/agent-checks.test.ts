import { type Check, checkRun, type Expect, runWarnings, type ToolCall } from './agent-checks';

const draft = { name: 'Pan', amount: 5000, type: 'expense' as const, category: '', date: '2026-11-25' };
const STAGED = 'Revisa el gasto y confírmalo.';
const rejected = (args: unknown): ToolCall => ({ name: 'addNewExpense', args, result: 'threw: {"status":"error"}' });
const accepted = (args: unknown): ToolCall => ({ name: 'addNewExpense', args, result: STAGED });

function run(e: Expect, toolCalls: ToolCall[], staged?: typeof draft, reply = STAGED) {
  return checkRun(e, { toolsCalled: toolCalls.map((c) => c.name), toolCalls, staged, reply, language: 'es' });
}

const failed = (checks: Check[]) => checks.filter((c) => !c.pass).map((c) => c.name);

describe('checkRun', () => {
  it('passes a clean call that stages the expected draft', () => {
    const checks = run({ tool: 'addNewExpense', amount: 5000 }, [accepted({ name: 'Pan', amount: '5000' })], draft);

    expect(failed(checks)).toEqual([]);
  });

  it('passes when a rejected call is fixed by the next one', () => {
    const calls = [rejected({ name: 'Pan', amount: '5 mil' }), accepted({ name: 'Pan', amount: '5000' })];

    expect(failed(run({ tool: 'addNewExpense', amount: 5000 }, calls, draft))).toEqual([]);
  });

  it('fails when the model calls the tool again after staging a draft, even if that call is rejected', () => {
    const calls = [accepted({ name: 'Pan', amount: '5000' }), rejected({ name: 'Pan', amount: 'x' })];

    expect(failed(run({ tool: 'addNewExpense', amount: 5000 }, calls, draft))).toEqual(['stops after the draft']);
  });

  it('says how many calls came after the draft', () => {
    const calls = [accepted({ name: 'Pan', amount: '5000' }), rejected({}), rejected({})];
    const why = (n: number) => run({ tool: 'addNewExpense' }, calls.slice(0, n + 1), draft).find((c) => c.name === 'stops after the draft')?.why;

    expect(why(1)).toBe('the model made 1 more tool call after staging a draft');
    expect(why(2)).toBe('the model made 2 more tool calls after staging a draft');
  });

  it('fails when the model stages a second draft', () => {
    const calls = [accepted({ name: 'Pan', amount: '5000' }), accepted({ name: 'Leche', amount: '1500' })];

    expect(failed(run({ tool: 'addNewExpense' }, calls, draft))).toEqual(['stops after the draft']);
  });

  it('fails when no draft is staged but one was expected', () => {
    const checks = run({ tool: 'addNewExpense', amount: 5000 }, [rejected({ name: 'Pan' })], undefined);

    expect(failed(checks)).toContain('draft');
  });

  it('expects a draft with `staged`, whatever it holds', () => {
    const empty = { ...draft, name: '', amount: 0 };

    expect(failed(run({ tool: 'addNewExpense', staged: true }, [accepted({})], empty))).toEqual([]);
    expect(failed(run({ tool: 'addNewExpense', staged: true }, [rejected({ amount: 'x' })], undefined))).toEqual(['draft']);
  });

  it('fails when the draft has the wrong amount', () => {
    const checks = run({ tool: 'addNewExpense', amount: 5000 }, [accepted({ name: 'Pan', amount: '500' })], { ...draft, amount: 500 });

    expect(failed(checks)).toEqual(['amount']);
  });

  it('fails a call on a case where the model must not act', () => {
    const checks = run({ noTools: true, noDraft: true }, [accepted({ name: 'Pan', amount: '5000' })], draft);

    expect(failed(checks)).toEqual(['no tools', 'no draft']);
  });

  it('fails when the run crashed or the reply is empty', () => {
    const checks = checkRun({ tool: 'addNewExpense' }, { error: 'boom', toolsCalled: [], toolCalls: [], reply: '', language: 'es' });

    expect(failed(checks)).toEqual(['finished', 'calls addNewExpense', 'visible reply']);
  });
});

describe('the arguments checks read the last call', () => {
  it('amountSent uses the last call, not the rejected first one', () => {
    const calls = [rejected({ name: 'Pan', amount: 'cinco' }), accepted({ name: 'Pan', amount: '5.000' })];

    expect(failed(run({ amountSent: 5000 }, calls, draft))).toEqual([]);
    expect(failed(run({ amountSent: 4000 }, calls, draft))).toEqual(['amount sent']);
  });

  it.each([[undefined], [null], [''], [0], ['0']])('noAmountSent accepts an amount of %p', (amount) => {
    expect(failed(run({ noAmountSent: true }, [accepted({ name: 'Pan', amount })], { ...draft, amount: 0 }))).toEqual([]);
  });

  it('noAmountSent fails when the last call invents an amount', () => {
    const calls = [accepted({ name: 'Pan' })];
    const retried = [rejected({ name: 'Pan' }), rejected({ name: 'Pan', amount: '1.5' })];

    expect(failed(run({ noAmountSent: true }, calls, { ...draft, amount: 0 }))).toEqual([]);
    expect(failed(run({ noAmountSent: true }, retried))).toEqual(['no amount sent']);
  });
});

describe('runWarnings', () => {
  const expectName = { nameOneOf: ['pan', 'pan de molde'] };

  it('is quiet for a listed name, ignoring case, accents and spaces', () => {
    expect(runWarnings(expectName, { toolCalls: [accepted({ name: 'Pán De Molde' })] })).toEqual([]);
  });

  it('warns about a name that is not listed, reading the last call', () => {
    const calls = [rejected({ name: 'pan' }), accepted({ name: 'Bencina' })];

    expect(runWarnings(expectName, { toolCalls: calls })).toEqual(['name is "Bencina", not one of "pan", "pan de molde"']);
  });

  it('is quiet when there is no name to judge', () => {
    expect(runWarnings(expectName, { toolCalls: [accepted({})] })).toEqual([]);
  });
});
