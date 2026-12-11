import { addNewExpenseTurn, requestAt, scriptedLLM, type ScriptedTurn } from '@/test/fake-llm';
import suite from '../../../evals/cases/movements.json';
import {
  buildMovementsAgentTools,
  buildMovementsSystemPrompt,
  createMovementsToolFunctions,
  type DraftValues,
  STAGED_REPLY,
  visibleContent,
} from './model';
import { runAgent } from './service';

// The app side of a few eval cases: given what a well-behaved model sends, the run must end
// the way the case's `expect` says. The evals measure the model; these pin everything else.

type Expect = { tool?: string; amount?: number; nameOneOf?: string[]; noDraft?: boolean; noTools?: boolean };
const cases = new Map(suite.cases.map((c) => [c.id, c as { id: string; input: string; expect: Expect }]));

async function run(caseId: string, turns: ScriptedTurn[]) {
  const c = cases.get(caseId)!;
  const staged: DraftValues[] = [];
  const { askLLM, requests } = scriptedLLM(turns);
  const result = await runAgent(
    {
      systemPrompt: buildMovementsSystemPrompt('es'),
      tools: buildMovementsAgentTools('es'),
      toolFunctions: createMovementsToolFunctions({ stageDraft: (v) => staged.push(v), getToday: () => suite.today, language: 'es' }),
    },
    c.input,
    { askLLM },
  );
  const toolsCalled = result.messages.flatMap((m) => m.tool_calls?.map((call) => call.function.name) ?? []);
  return { expect: c.expect, staged: staged.at(-1), reply: visibleContent(result.text), toolsCalled, requests };
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

type Run = Awaited<ReturnType<typeof run>>;

function expectToolCallsMatch(r: Run) {
  const e = r.expect;
  if (e.tool) expect(r.toolsCalled).toContain(e.tool);
  if (e.noTools) expect(r.toolsCalled).toEqual([]);
}

function expectSingleToolCall(r: Run) {
  if (r.expect.amount !== undefined) expect(r.toolsCalled).toHaveLength(1);
}

function expectDraftMatches(r: Run) {
  const e = r.expect;
  if (e.noDraft) expect(r.staged).toBeUndefined();
  if (e.amount !== undefined) expect(r.staged?.amount).toBe(e.amount);
  if (e.nameOneOf) expect(e.nameOneOf.some((n) => norm(r.staged?.name ?? '') === norm(n))).toBe(true);
}

// The case's own `expect`, as assertions. Mirrors checkRun() in evals/movements-agent.eval.ts;
// the two are kept in sync by hand.
function expectMatchesCase(r: Run) {
  expectToolCallsMatch(r);
  expectSingleToolCall(r);
  expectDraftMatches(r);
  expect(r.reply.length).toBeGreaterThan(0);
}

describe('eval cases, app side', () => {
  it.each([
    ['words-mid', { name: 'Almuerzo', amount: '3.500' }],
    ['words-large', { name: 'Cine', amount: '25990' }],
    ['entity-papajohns', { name: 'Pizza Papa Johns', amount: '19000' }],
  ])('%s: one addNewExpense call stages the expected draft and ends the run', async (caseId, args) => {
    const r = await run(caseId, [addNewExpenseTurn(args)]);

    expectMatchesCase(r);
    expect(r.staged).toEqual({ name: args.name, amount: r.expect.amount, type: 'expense', category: '', date: suite.today });
    expect(r.reply).toBe(STAGED_REPLY.es);
    expect(r.requests).toHaveLength(1);
  });

  it('hybrid-mil: a spoken amount is sent back as an error, and the retry stages the draft', async () => {
    const r = await run('hybrid-mil', [addNewExpenseTurn({ name: 'Gimnasio', amount: '9 mil' }), addNewExpenseTurn({ name: 'Gimnasio', amount: '9000' })]);

    expect(JSON.parse(requestAt(r.requests, 1).messages.at(-1)!.content)).toEqual({
      status: 'error',
      errors: { amount: 'needs digits, got "9 mil"' },
    });
    // The scripted first call is rejected on purpose, so this case makes two calls.
    expect(r.toolsCalled).toHaveLength(2);
    expectToolCallsMatch(r);
    expectDraftMatches(r);
    expect(r.reply).toBe(STAGED_REPLY.es);
  });

  it('missing-amount: the error goes back to the model and its reply is shown, with no draft', async () => {
    const r = await run('missing-amount', [addNewExpenseTurn({ name: 'Comida' }), { text: 'Falta el monto. Dime el gasto completo.' }]);

    expect(JSON.parse(requestAt(r.requests, 1).messages.at(-1)!.content)).toEqual({
      status: 'error',
      errors: { amount: 'missing; needs digits' },
    });
    expectMatchesCase(r);
    expect(r.reply).toBe('Falta el monto. Dime el gasto completo.');
  });

  it('missing-everything: both fields are reported missing', async () => {
    const r = await run('missing-everything', [addNewExpenseTurn({}), { text: '¿Qué compraste y cuánto fue?' }]);

    expect(JSON.parse(requestAt(r.requests, 1).messages.at(-1)!.content)).toEqual({
      status: 'error',
      errors: { name: 'missing; needs 2+ chars', amount: 'missing; needs digits' },
    });
    expectMatchesCase(r);
  });

  it('not-an-expense: a plain reply, with thinking and tool markup hidden from the user', async () => {
    const r = await run('not-an-expense', [{ text: '<think>no es un gasto</think>Puedo anotar tus gastos.' }]);

    expectMatchesCase(r);
    expect(r.reply).toBe('Puedo anotar tus gastos.');
    expect(r.requests).toHaveLength(1);
  });
});
