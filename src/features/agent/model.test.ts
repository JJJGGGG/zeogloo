import {
  AMOUNT_DROPPED_REPLY,
  buildMovementsAgentTools,
  buildMovementsSystemPrompt,
  createMovementsToolFunctions,
  discardedDraft,
  endingReply,
  FIX_AND_RETRY_STEP,
  hasOpenDraft,
  normalizeModelAmount,
  draftFromAnswer,
  expenseGrammar,
  parseRoute,
  EXPENSE_PROMPT,
  ROUTER_PROMPT,
  parseToolArgs,
  reopenedDraft,
  retriedTurn,
  savedDraft,
  savingDraft,
  type Draft,
  withCard,
  withChangedDraft,
  withMessage,
  withNewDraft,
  STAGED_REPLY,
  startMessages,
  toolFailureContent,
  ToolError,
  toolMessage,
  toolSchemasForModel,
  visibleContent,
  withCallIds,
} from './model';
import type { Language } from '@/domain/language';
import { newCardState } from '@/features/movements/model';

const TODAY = '2026-11-25';
const LANGUAGES: Language[] = ['es', 'en'];
const TOOLS = buildMovementsAgentTools('es');

function makeDeps(language: Language = 'es', message = 'Almuerzo 4500') {
  return {
    stageDraft: jest.fn(),
    getToday: jest.fn(() => TODAY),
    language,
    message,
  };
}

describe('system prompt', () => {
  const prompt = buildMovementsSystemPrompt('es');

  it.each(LANGUAGES)('contains no date (%s)', (language) => {
    expect(buildMovementsSystemPrompt(language)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('asks for Spanish answers when the setting is es', () => {
    expect(prompt).toContain('Always answer in Spanish.');
  });

  it('asks for English answers when the setting is en', () => {
    expect(buildMovementsSystemPrompt('en')).toContain('Always answer in English.');
  });

  it('tells the model to use <tool_call> tags and holds no guidance for a single tool', () => {
    expect(prompt).toContain('<tool_call>');
    expect(prompt).not.toMatch(/addNewExpense/);
  });

  it('puts the call-anyway rule in the tool description and the fix-and-retry follow-up in the error', () => {
    expect(JSON.stringify(TOOLS)).toMatch(/even if the price is missing/);
    expect(FIX_AND_RETRY_STEP).toMatch(/do it again/);
  });

  it('never mentions a draft, a carried exchange, dates or categories', () => {
    expect(prompt).not.toMatch(/draft|last exchange|date|categor/i);
  });

  it('only mentions tools that exist', () => {
    const names = TOOLS.map((t) => t.function.name);
    const mentioned = prompt.match(/\b(get|add)[A-Z]\w+/g) ?? [];
    for (const m of mentioned) expect(names).toContain(m);
  });

  it.each(LANGUAGES)('stays within the prompt budget planned for N_CTX (%s)', (language) => {
    // load-llama-model.ts (N_CTX) budgets ~600-1000 prompt tokens incl. tool schemas; ~4 chars/token.
    const chars = buildMovementsSystemPrompt(language).length + JSON.stringify(buildMovementsAgentTools(language)).length;
    expect(chars / 4).toBeLessThan(1000);
  });

  it.each(LANGUAGES)('matches the snapshot (%s; review prompt changes deliberately)', (language) => {
    expect({ prompt: buildMovementsSystemPrompt(language), tools: buildMovementsAgentTools(language) }).toMatchSnapshot();
  });
});

describe.each(LANGUAGES)('tool schemas (%s)', (language) => {
  const fns = createMovementsToolFunctions(makeDeps(language));
  const tools = buildMovementsAgentTools(language);

  it('has a function for every tool and a tool for every function', () => {
    expect(tools.map((t) => t.function.name).sort()).toEqual(Object.keys(fns).sort());
  });

  it('has non-empty descriptions', () => {
    for (const t of tools) expect(t.function.description.length).toBeGreaterThan(10);
  });

  it('uses object parameters with typed properties', () => {
    for (const t of tools) {
      expect(t.type).toBe('function');
      expect(t.function.parameters.type).toBe('object');
      for (const prop of Object.values(t.function.parameters.properties) as any[]) {
        expect(['string', 'number', 'integer', 'boolean', 'object', 'array']).toContain(prop.type);
        expect(prop.description).toBeTruthy();
      }
    }
  });

  it('asks addNewExpense only for name and amount, and ends the run on success', () => {
    const add = tools.find((t) => t.function.name === 'addNewExpense')!;
    expect(Object.keys(add.function.parameters.properties).sort()).toEqual(['amount', 'name']);
    expect(add.end_in_tool_use).toBe(true);
  });
});

describe('tool functions', () => {
  const name = 'Almuerzo';

  it.each([['4.500'], ['$ 4.500'], [4500], [-4500], ['-4500']])(
    'addNewExpense stages amount %p as a 4500 expense, dated today with no category',
    async (amount) => {
      const deps = makeDeps();
      const result = await createMovementsToolFunctions(deps).addNewExpense({ name, amount });

      expect(deps.stageDraft).toHaveBeenCalledWith({ name, amount: 4500, type: 'expense', category: '', date: TODAY });
      expect(result).toBe(STAGED_REPLY.es);
    },
  );

  it.each([
    ['es', 'seiscientos cuarenta y nueve mil novecientos noventa', 649990],
    ['es', 'un peso', 1],
    ['en', 'eight hundred thousand', 800000],
  ] as const)('addNewExpense stages the amount said in words (%s: %s)', async (language, amount, expected) => {
    const deps = makeDeps(language, `Almuerzo ${amount}`);
    await createMovementsToolFunctions(deps).addNewExpense({ name, amount });

    expect(deps.stageDraft).toHaveBeenCalledWith({ name, amount: expected, type: 'expense', category: '', date: TODAY });
  });

  // The draft the card gets; after a rejected amount, the one staged when the model gives up.
  const draftFrom = async (message: string, params: { name?: string; amount?: string }) => {
    const deps = makeDeps('es', message);
    try {
      await createMovementsToolFunctions(deps).addNewExpense(params);
    } catch (err) {
      (err as ToolError).retry!.giveUp();
    }
    return deps.stageDraft.mock.calls[0][0];
  };

  it.each([
    ['Compré marraquetas, mil quinientos', 'quinientos'],
    ['Me salió ocho mil la once', 'ocho mil quinientos'],
    ['Pagué 23.500 en el auto', '2350'],
    ['Compré un pan en la panadería', 'cuatro mil quinientos'],
    ['Compré un pan en la panadería', 'pan'],
    ['Gasté 9,000 en pan', '9,000'],
  ])('leaves empty an amount the user did not say (%j sent as %j)', async (message, amount) => {
    expect(await draftFrom(message, { amount })).toMatchObject({ amount: 0 });
  });

  const rejectionOf = async (run: Promise<string>) => {
    const error = await run.then(
      () => undefined,
      (err: ToolError) => err,
    );
    expect(error).toBeInstanceOf(ToolError);
    return error!;
  };

  it.each([
    ['Pagué la cuenta, quince mil novecientos noventa', '"quince mil novecientos noventa"'],
    ['Tenía 20000 y gasté 15990 en pizza', '"20000" or "15990"'],
    ['Pagué 23.500 en el auto', '"23.500"'],
    ['Gasté 9,000 en pan', '"9000"'],
    ['Pagué un millón y medio', '"un millón y medio"'],
    ['Me costó dos millones y medio', '"dos millones y medio"'],
  ])('asks once for a wrong amount again, offering the numbers as said (%j)', async (message, offered) => {
    const deps = makeDeps('es', message);

    const error = await rejectionOf(createMovementsToolFunctions(deps).addNewExpense({ name: 'Cuenta', amount: 'quinientos' }));

    expect(JSON.parse(error.message)).toEqual({ status: 'error', next: `Call addNewExpense again, replacing amount with ${offered}, or leave amount blank.` });
    expect(error.retry?.argument).toBe('amount');
    expect(deps.stageDraft).not.toHaveBeenCalled();
  });

  it.each(LANGUAGES)('says the amount was dropped when the retry is wrong too (%s)', async (language) => {
    const deps = makeDeps(language);
    const fns = createMovementsToolFunctions(deps);
    await rejectionOf(fns.addNewExpense({ name, amount: '99' }));

    await expect(fns.addNewExpense({ name, amount: '99' })).resolves.toBe(AMOUNT_DROPPED_REPLY[language]);
    expect(deps.stageDraft).toHaveBeenCalledWith(expect.objectContaining({ name, amount: 0 }));
  });

  it('says the amount was dropped when the retry leaves it out, or the model gives up', async () => {
    const fns = createMovementsToolFunctions(makeDeps());
    const error = await rejectionOf(fns.addNewExpense({ name, amount: '99' }));

    await expect(fns.addNewExpense({ name })).resolves.toBe(AMOUNT_DROPPED_REPLY.es);
    expect(error.retry?.giveUp()).toBe(AMOUNT_DROPPED_REPLY.es);
  });

  it('keeps the usual reply when the retry gets the amount right', async () => {
    const fns = createMovementsToolFunctions(makeDeps());
    await rejectionOf(fns.addNewExpense({ name, amount: '99' }));

    await expect(fns.addNewExpense({ name, amount: '4500' })).resolves.toBe(STAGED_REPLY.es);
  });

  it.each([['0'], [0], [''], [undefined]])('asks for no retry when the model sends no amount (%p)', async (amount) => {
    const result = await createMovementsToolFunctions(makeDeps()).addNewExpense({ name, amount } as any);

    expect(result).toBe(STAGED_REPLY.es);
  });

  it('asks for no retry when the message has no number', async () => {
    const deps = makeDeps('es', 'Compré un pan');

    const result = await createMovementsToolFunctions(deps).addNewExpense({ name: 'Pan', amount: 'cuatro mil quinientos' });

    expect(result).toBe(STAGED_REPLY.es);
  });

  it.each([
    ['Gasté ocho mil en pan', '8000', 8000],
    ['Gasté 8.000 en pan', '8000', 8000],
    ['Gasté 5 mil en pan', '5000', 5000],
    ['Pagué un millón y medio', 'un millón y medio', 1500000],
    ['Gasté 9,000 en pan', '9000', 9000],
  ])('accepts the value the user said, however written (%j sent as %j)', async (message, amount, expected) => {
    expect(await draftFrom(message, { amount })).toMatchObject({ amount: expected });
  });

  it.each([
    ['Me cobraron por arreglar el techo', 'arreglo de techo'],
    ['Cargué el celular', 'cargar celular'],
    ['Compré pan', 'Panes'],
    ['Pagué la panadería', 'panaderia'],
    ['Cené, cinco mil', 'Cena'],
    ['Almorcé, cinco mil', 'Almuerzo'],
    ['Fui al supermercado', 'mercado'],
    ['Me cobraron por reparar la puerta', 'reparación'],
  ])('keeps a name with a word the user said (%j named %j)', async (message, said) => {
    expect(await draftFrom(message, { name: said })).toMatchObject({ name: said });
  });

  it.each([
    ['Me salió ocho mil la once', 'compra de leche'],
    ['Pagué un millón en la universidad', 'tuition fee'],
    ['Cargué la bip', 'Bencina'],
    ['Gasté siete mil', 'Pan'],
  ])('leaves empty a name the user did not say (%j named %j)', async (message, madeUp) => {
    expect(await draftFrom(message, { name: madeUp })).toMatchObject({ name: '' });
  });

  it('ignores a category or date sent by the model', async () => {
    const deps = makeDeps();
    await createMovementsToolFunctions(deps).addNewExpense({ name, amount: '4500', category: 'Comida', date: '2026-01-01' });

    expect(deps.stageDraft).toHaveBeenCalledWith({ name, amount: 4500, type: 'expense', category: '', date: TODAY });
  });

  it.each(LANGUAGES)('returns the localized staged reply (%s)', async (language) => {
    expect(await createMovementsToolFunctions(makeDeps(language)).addNewExpense({ name, amount: '4500' })).toBe(STAGED_REPLY[language]);
  });

  it.each([
    ['missing amount', { name }, { name, amount: 0 }],
    ['zero amount', { name, amount: '0' }, { name, amount: 0 }],
    ['missing name', { amount: '4500' }, { name: '', amount: 4500 }],
    ['no params', undefined, { name: '', amount: 0 }],
  ])('addNewExpense stages a draft with the %s left empty', async (_label, params, staged) => {
    const deps = makeDeps();
    const result = await createMovementsToolFunctions(deps).addNewExpense(params as any);

    expect(deps.stageDraft).toHaveBeenCalledWith({ ...staged, type: 'expense', category: '', date: TODAY });
    expect(result).toBe(STAGED_REPLY.es);
  });

  it('tells the model to fix a name that is too short, without staging', async () => {
    const deps = makeDeps();
    const call = createMovementsToolFunctions(deps).addNewExpense({ name: 'P', amount: '4500' });

    await expect(call).rejects.toBeInstanceOf(ToolError);
    await expect(call).rejects.toThrow(JSON.stringify({ status: 'error', errors: { name: 'must be 2+ characters, got "P"' }, next: FIX_AND_RETRY_STEP }));
    expect(deps.stageDraft).not.toHaveBeenCalled();
  });
});

// Staging is the only side effect available: the module has no way to write.
// Its only movements import is the pure model: not the index (which exports useRecordMovement),
// not the repository, service or hooks, and nothing from db/.
it('the model never imports the DB layer', () => {
  const src = require('fs').readFileSync(require.resolve('./model.ts'), 'utf8');
  expect(src).not.toMatch(/features\/movements(['"]|\/(?!model['"]))|@\/db\//);
});

describe('visibleContent', () => {
  it('strips closed think and tool_call blocks', () => {
    expect(visibleContent('<think>razono</think>Listo.<tool_call>{"name":"x"}</tool_call>')).toBe('Listo.');
  });

  it('strips an unterminated think block while streaming', () => {
    expect(visibleContent('Hola <think>todavía pensando')).toBe('Hola');
  });

  it('strips multiple blocks and trims', () => {
    expect(visibleContent('  <think>a</think> Uno <think>b</think> dos  ')).toBe('Uno  dos');
  });

  it('returns empty when only hidden content is present', () => {
    expect(visibleContent('<tool_call>{}</tool_call>')).toBe('');
  });
});

describe('agent loop decisions', () => {
  const echo = { type: 'function', function: { name: 'echo', description: 'Echoes.', parameters: { type: 'object', properties: {} } } } as const;
  const ending = { ...echo, end_in_tool_use: true, function: { ...echo.function, name: 'stage' } } as const;
  const result = (name: string, failed = false) => ({ callId: 'c', name, content: `${name} out`, failed });

  it('startMessages holds only the system prompt and the user message', () => {
    expect(startMessages('SYSTEM', 'hola')).toEqual([
      { role: 'system', content: 'SYSTEM' },
      { role: 'user', content: 'hola' },
    ]);
  });

  it('toolSchemasForModel leaves out end_in_tool_use', () => {
    expect(toolSchemasForModel([ending])).toEqual([{ type: 'function', function: ending.function }]);
  });

  it('withCallIds keeps existing ids and numbers the rest by turn and position', () => {
    const call = (name: string, id?: string) => ({ id, type: 'function' as const, function: { name, arguments: '{}' } });

    expect(withCallIds([call('a', 'x'), call('b')], 2)!.map((c) => c.id)).toEqual(['x', 'call_b_2_1']);
    expect(withCallIds(undefined, 0)).toBeUndefined();
  });

  it.each([
    [undefined, {}],
    [null, {}],
    ['', {}],
    ['{"value":"a"}', { value: 'a' }],
    [{ value: 'obj' }, { value: 'obj' }],
  ])('parseToolArgs reads %p', (raw, parsed) => {
    expect(parseToolArgs(raw)).toEqual(parsed);
  });

  it.each([
    ['{value:', /no son JSON válido/],
    ['[1,2]', /deben ser un objeto JSON/],
    ['null', /deben ser un objeto JSON/],
    ['42', /deben ser un objeto JSON/],
    [42, /tipo inesperado/],
    [[1], /tipo inesperado \(object\)/],
  ])('parseToolArgs rejects %p with a reason for the model', (raw, reason) => {
    expect(() => parseToolArgs(raw)).toThrow(reason);
  });

  it('toolFailureContent wraps the reason so the model retries', () => {
    expect(toolFailureContent('echo', 'db caída')).toBe(
      'Error al ejecutar la herramienta "echo": db caída. Revisa los argumentos e inténtalo de nuevo.',
    );
  });

  it('toolMessage answers the call by id', () => {
    expect(toolMessage(result('echo'))).toEqual({ role: 'tool', tool_call_id: 'c', content: 'echo out' });
  });

  it('endingReply is the first successful end_in_tool_use output', () => {
    expect(endingReply([echo, ending], [result('echo'), result('stage')])).toBe('stage out');
  });

  it('endingReply keeps the run going when the ending tool failed or none was called', () => {
    expect(endingReply([echo, ending], [result('stage', true)])).toBeNull();
    expect(endingReply([echo, ending], [result('echo')])).toBeNull();
  });
});

describe('retriedTurn', () => {
  const call = (id: string, args: string) => ({ id, type: 'function' as const, function: { name: 'addNewExpense', arguments: args } });
  const turn = { role: 'assistant' as const, content: '<think>pagó quinientos</think>', tool_calls: [call('a', '{"name":"Pan","amount":"quinientos"}')] };
  const result = { callId: 'a', name: 'addNewExpense', content: 'error', failed: true };

  it('keeps a turn whose calls all succeeded', () => {
    expect(retriedTurn(turn, [{ ...result, failed: false }])).toBe(turn);
  });

  it('drops the text of a turn with a failed call, keeping the call', () => {
    expect(retriedTurn(turn, [result])).toEqual({ ...turn, content: '' });
  });

  it('leaves out a call that was skipped', () => {
    const two = { ...turn, tool_calls: [...turn.tool_calls, call('b', '{"broken')] };

    expect(retriedTurn(two, [result]).tool_calls!.map((c) => c.id)).toEqual(['a']);
  });

  it('leaves the rejected argument out', () => {
    const [kept] = retriedTurn(turn, [{ ...result, retry: { argument: 'amount', giveUp: () => '' } }]).tool_calls!;

    expect(kept!.function.arguments).toBe('{"name":"Pan"}');
  });
});

describe('drafts', () => {
  const values = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: '', date: '2026-11-25' };

  const review: Draft = { id: 1, status: 'review', values, card: newCardState(values) };
  const user = { role: 'user' as const, content: 'almuerzo 4500' };

  it('withMessage adds the message at the end', () => {
    expect(withMessage(withNewDraft([], values), user)).toEqual([
      { kind: 'draft', draft: review },
      { kind: 'message', message: user },
    ]);
  });

  it('withNewDraft adds a review after what is there, with a new id even for the same values', () => {
    const chat = withNewDraft(withMessage(withNewDraft([], values), user), values);
    expect(chat.map((item) => item.kind)).toEqual(['draft', 'message', 'draft']);
    expect(chat[2]).toEqual({ kind: 'draft', draft: { ...review, id: 2 } });
  });

  it('withChangedDraft changes only that draft, without moving anything', () => {
    const chat = withNewDraft(withMessage(withNewDraft([], values), user), values);
    expect(withChangedDraft(chat, 1, discardedDraft)).toEqual([
      { kind: 'draft', draft: { ...review, status: 'discarded' } },
      chat[1],
      chat[2],
    ]);
  });

  it.each([
    ['review', true],
    ['saving', true],
    ['saved', false],
    ['discarded', false],
  ] as const)('hasOpenDraft with a %p draft is %p', (status, open) => {
    expect(hasOpenDraft([{ kind: 'draft', draft: { ...review, status } }])).toBe(open);
  });

  it('hasOpenDraft is false with no draft', () => {
    expect(hasOpenDraft(withMessage([], user))).toBe(false);
  });

  it('a draft goes to saving, then saved with the stored values', () => {
    const stored = { ...values, name: 'Almuerzo guardado' };
    expect(savingDraft(review)).toEqual({ ...review, status: 'saving' });
    expect(savedDraft(savingDraft(review), stored)).toEqual({ ...review, status: 'saved', values: stored });
  });

  it('a failed save puts the draft back to review with its values', () => {
    expect(reopenedDraft(savingDraft(review))).toEqual(review);
  });

  it('discardedDraft closes the draft and keeps its values', () => {
    expect(discardedDraft(review)).toEqual({ ...review, status: 'discarded' });
  });

  it('withCard changes only the card', () => {
    expect(withCard(review, (card) => ({ ...card, failure: 'saveFailed' }))).toEqual({
      ...review,
      card: { ...review.card, failure: 'saveFailed' },
    });
  });
});

describe('normalizeModelAmount', () => {
  it.each([
    [4500],
    ['4500'],
    ['4.500'],
    ['$4.500'],
    ['$ 4.500'],
    [-4500],
    ['-4500'],
    ['-$4.500'],
    [' 4500 '],
  ])('%p -> 4500', (value) => {
    expect(normalizeModelAmount(value, 'es')).toEqual({ ok: true, value: 4500 });
  });

  it('reads several thousands dots', () => {
    expect(normalizeModelAmount('$1.234.500', 'es')).toEqual({ ok: true, value: 1234500 });
  });

  it.each([
    ['4.500 Pesos', 4500],
    ['1000 de pesos', 1000],
    ['1.000 en pesos', 1000],
  ])('reads grouped digits and a trailing currency: %p -> %d', (value, expected) => {
    expect(normalizeModelAmount(value, 'es')).toEqual({ ok: true, value: expected });
  });

  it.each(['39,800', '1,000,000', '1,5', '4,50', '1,0000', '1.000,000', '2350.00', '1,000,000 USD'])('rejects %p', (value) => {
    expect(normalizeModelAmount(value, 'es')).toEqual({ ok: false, error: 'invalid' });
  });

  it.each([
    ['es', 'ochocientos mil', 800000],
    ['es', 'diez millones de pesos', 10000000],
    ['es', 'cinco mil pesos', 5000],
    ['es', 'un peso', 1],
    ['es', 'cuatro mil', 4000],
    ['es', '9 mil', 9000],
    ['es', '4 500', 4500],
    ['es', '1e3', 1000],
    ['es', 'veinticinco mil novecientos noventa pesos', 25990],
    ['en', 'one hundred twenty thousand', 120000],
  ] as const)('reads number words in %s: %p -> %d', (language, value, expected) => {
    expect(normalizeModelAmount(value, language)).toEqual({ ok: true, value: expected });
  });

  it('reads number words in the app language only', () => {
    expect(normalizeModelAmount('ochocientos mil', 'en')).toEqual({ ok: false, error: 'invalid' });
  });

  it.each([[undefined], [null], [''], ['  '], ['$']])('%p -> empty', (value) => {
    expect(normalizeModelAmount(value, 'es')).toEqual({ ok: false, error: 'empty' });
  });

  it.each([[0], [-0], ['0'], ['$ 0']])('%p -> zero', (value) => {
    expect(normalizeModelAmount(value, 'es')).toEqual({ ok: false, error: 'zero' });
  });

  it.each([
    ['45,5'],
    ['45.50'],
    [45.5],
    ['4.5'],
    ['4,500'],
    ['4500abc'],
    ['--4500'],
    ['4 5 0 0'],
    ['0x10'],
    [Number.NaN],
    [Number.POSITIVE_INFINITY],
    [1e21],
    [true],
    [false],
    [[]],
    [['4500']],
    [{}],
  ])('%p -> invalid', (value) => {
    expect(normalizeModelAmount(value, 'es')).toEqual({ ok: false, error: 'invalid' });
  });
});

describe('parseRoute', () => {
  it.each([
    ['Reason: paid for it\nCategory: expense', 'expense'],
    ['Reason: a greeting\nCategory: other', 'other'],
    ['', null],
    ['Reason: other', null],
    ['Reason: paid\nCategory: income', null],
  ])('reads "%s" as %s', (answer, route) => {
    expect(parseRoute(answer)).toBe(route);
  });
});

describe('expenseGrammar', () => {
  it('lets the amount be one of the numbers said, once each, or empty', () => {
    const said = [{ value: 3000, text: 'tres mil' }, { value: 5000, text: '5000' }, { value: 3000, text: 'tres mil' }];

    expect(expenseGrammar(said)).toContain('amount ::= " tres mil" | " 5000" | ""\n');
  });

  it('only allows an empty amount when no number was said', () => {
    expect(expenseGrammar([])).toContain('amount ::= ""\n');
  });
});

describe('the router and expense prompts', () => {
  it.each([
    ['router', ROUTER_PROMPT],
    ['expense', EXPENSE_PROMPT],
  ])('the %s prompt stays within the budget planned for N_CTX, and matches the snapshot', (_, prompt) => {
    // ~4 chars per token.
    expect(prompt.length / 4).toBeLessThan(1000);
    expect(prompt).toMatchSnapshot();
  });
});

describe('draftFromAnswer', () => {
  const context = { message: 'gasté tres mil en pan', said: [{ value: 3000, text: 'tres mil' }], date: '2026-11-25' };
  const draft = (answer: string) => draftFromAnswer(answer, context);

  it('stages the amount said and the name, dated today, with no category', () => {
    expect(draft('amount: tres mil\nname: Pan')).toEqual({ name: 'Pan', amount: 3000, type: 'expense', category: '', date: '2026-11-25' });
  });

  it.each(['amount:\nname:', 'something else', ''])('leaves both empty for "%s"', (answer) => {
    expect(draft(answer)).toMatchObject({ name: '', amount: 0 });
  });

  it('leaves the amount empty when it is not one of the numbers said', () => {
    expect(draft('amount: cinco mil\nname: Pan')).toMatchObject({ name: 'Pan', amount: 0 });
  });

  it('leaves the amount empty when the number is too long to hold exactly', () => {
    const said = [{ value: 12345678901234567000, text: '12345678901234567890' }];

    expect(draftFromAnswer('amount: 12345678901234567890\nname:', { ...context, said })).toMatchObject({ amount: 0 });
  });

  it.each(['P', 'Leche'])('leaves the name empty for "%s", too short or never said', (name) => {
    expect(draft(`amount: tres mil\nname: ${name}`)).toMatchObject({ name: '', amount: 3000 });
  });
});
