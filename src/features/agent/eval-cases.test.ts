import { expenseLLM, otherLLM } from '@/test/fake-llm';
import { checkRun, type Expect } from '../../../evals/agent-checks';
import suite from '../../../evals/cases/movements.json';
import { OTHER_REPLY, STAGED_REPLY } from './model';
import { createAgentService } from './service';

// The app side of a few eval cases: given what a well-behaved model answers, the run must end
// the way the case's `expect` says. The evals measure the model; these pin everything else.

type Case = { id: string; input: string; expect: Expect };
const cases = new Map(suite.cases.map((c) => [c.id, c as Case]));

async function run(caseId: string, { askLLM }: ReturnType<typeof otherLLM>) {
  const c = cases.get(caseId)!;
  const agent = createAgentService({
    speechToText: { transcribe: async (_audio, language) => ({ text: c.input, language, model: 'm', ms: 1 }) },
    languageModel: { ask: askLLM },
    today: () => suite.today,
    language: () => 'es',
  });
  const { reply, draft: staged } = await agent.interpret(new ArrayBuffer(0));
  return { expect: c.expect, reply, staged };
}

// The case's own `expect`, graded by the same checkRun() the eval uses (except the name warning).
function expectMatchesCase(r: Awaited<ReturnType<typeof run>>) {
  expect(checkRun(r.expect, r).filter((check) => !check.pass)).toEqual([]);
}

describe('eval cases, app side', () => {
  it.each([
    ['words-mid', { name: 'Almuerzo', amount: 'tres mil quinientos' }],
    ['words-large', { name: 'Cine', amount: 'veinticinco mil novecientos noventa' }],
    ['entity-papajohns', { name: 'Pizza Papa Johns', amount: 'diecinueve mil' }],
  ])('%s: the filled values stage the expected draft', async (caseId, filled) => {
    const r = await run(caseId, expenseLLM(filled));

    expectMatchesCase(r);
    expect(r.staged).toEqual({ name: filled.name, amount: r.expect.amount, type: 'expense', category: '', date: suite.today });
    expect(r.reply).toBe(STAGED_REPLY.es);
  });

  it('missing-amount: the draft is staged with the amount empty', async () => {
    const r = await run('missing-amount', expenseLLM({ name: 'Comida' }));

    expectMatchesCase(r);
    expect(r.staged).toMatchObject({ name: 'Comida', amount: 0 });
  });

  it('not-an-expense: the fixed reply and no draft', async () => {
    const r = await run('not-an-expense', otherLLM());

    expectMatchesCase(r);
    expect(r.reply).toBe(OTHER_REPLY.es);
  });
});
