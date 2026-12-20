import { addNewExpenseTurn, requestAt, scriptedLLM, type ScriptedTurn } from '@/test/fake-llm';
import { checkRun, type Expect, type ToolCall } from '../../../evals/agent-checks';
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

type Case = { id: string; input: string; expect: Expect };
const cases = new Map(suite.cases.map((c) => [c.id, c as Case]));

// Every call the model made and what the tool answered, as the eval runner records them.
function recordCalls(fns: ReturnType<typeof createMovementsToolFunctions>, log: ToolCall[]) {
  return {
    addNewExpense: async (args: any) => {
      try {
        const result = await fns.addNewExpense(args);
        log.push({ name: 'addNewExpense', args, result });
        return result;
      } catch (err) {
        log.push({ name: 'addNewExpense', args, result: `threw: ${err instanceof Error ? err.message : String(err)}` });
        throw err;
      }
    },
  };
}

async function run(caseId: string, turns: ScriptedTurn[]) {
  const c = cases.get(caseId)!;
  const staged: DraftValues[] = [];
  const toolCalls: ToolCall[] = [];
  const { askLLM, requests } = scriptedLLM(turns);
  const result = await runAgent(
    {
      systemPrompt: buildMovementsSystemPrompt('es'),
      tools: buildMovementsAgentTools('es'),
      toolFunctions: recordCalls(createMovementsToolFunctions({ stageDraft: (v) => staged.push(v), getToday: () => suite.today, language: 'es' }), toolCalls),
    },
    c.input,
    { askLLM },
  );
  const toolsCalled = result.messages.flatMap((m) => m.tool_calls?.map((call) => call.function.name) ?? []);
  return { expect: c.expect, staged: staged.at(-1), reply: visibleContent(result.text), toolsCalled, toolCalls, requests };
}

type Run = Awaited<ReturnType<typeof run>>;

// The case's own `expect`, graded by the same checkRun() the eval uses (except the name warning).
function expectMatchesCase(r: Run) {
  const failed = checkRun(r.expect, r).filter((check) => !check.pass);
  expect(failed).toEqual([]);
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

  it('words-mil: an amount that is not a number is sent back as an error, and the retry stages the draft', async () => {
    const r = await run('words-mil', [addNewExpenseTurn({ name: 'Gimnasio', amount: '9 mil' }), addNewExpenseTurn({ name: 'Gimnasio', amount: '9000' })]);

    expect(JSON.parse(requestAt(r.requests, 1).messages.at(-1)!.content)).toEqual({
      status: 'error',
      errors: { amount: 'must be a number, got "9 mil"' },
      next: 'Fix it and do it again.',
    });
    // The scripted first call is rejected on purpose, so this case makes two calls.
    expect(r.toolsCalled).toHaveLength(2);
    expectMatchesCase(r);
    expect(r.reply).toBe(STAGED_REPLY.es);
  });

  it('missing-amount: the draft is staged with the amount empty', async () => {
    const r = await run('missing-amount', [addNewExpenseTurn({ name: 'Comida' })]);

    expectMatchesCase(r);
    expect(r.staged).toMatchObject({ name: 'Comida', amount: 0 });
    expect(r.reply).toBe(STAGED_REPLY.es);
    expect(r.requests).toHaveLength(1);
  });

  it('missing-everything: the draft is staged with the name and the amount empty', async () => {
    const r = await run('missing-everything', [addNewExpenseTurn({})]);

    expectMatchesCase(r);
    expect(r.staged).toMatchObject({ name: '', amount: 0 });
  });

  it('not-an-expense: a plain reply, with thinking and tool markup hidden from the user', async () => {
    const r = await run('not-an-expense', [{ text: '<think>no es un gasto</think>Puedo anotar tus gastos.' }]);

    expectMatchesCase(r);
    expect(r.reply).toBe('Puedo anotar tus gastos.');
    expect(r.requests).toHaveLength(1);
  });
});
