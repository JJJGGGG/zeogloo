import {
  amountFieldText,
  buildMovementsAgentTools,
  buildMovementsSystemPrompt,
  createMovementsToolFunctions,
  discardedDraft,
  draftFailure,
  editedDraftValues,
  reviewedDraftValues,
  toDraftForm,
  endingReply,
  hasOpenDraft,
  normalizeModelAmount,
  parseToolArgs,
  reopenedDraft,
  savedDraft,
  savingDraft,
  type Draft,
  newCardState,
  withCard,
  withCardField,
  withChangedDraft,
  withSaveFailure,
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
import { ZodError } from 'zod';

const TODAY = '2026-11-25';
const LANGUAGES: Language[] = ['es', 'en'];
const TOOLS = buildMovementsAgentTools('es');

function makeDeps(language: Language = 'es') {
  return {
    stageDraft: jest.fn(),
    getToday: jest.fn(() => TODAY),
    language,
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

  it('tells the model to use <tool_call> tags, retry fixable errors and report missing values', () => {
    expect(prompt).toContain('<tool_call>');
    expect(prompt).toMatch(/If addNewExpense returns an error you can fix/);
    expect(prompt).toMatch(/say the whole expense again/);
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

  it('ignores a category or date sent by the model', async () => {
    const deps = makeDeps();
    await createMovementsToolFunctions(deps).addNewExpense({ name, amount: '4500', category: 'Comida', date: '2026-01-01' });

    expect(deps.stageDraft).toHaveBeenCalledWith({ name, amount: 4500, type: 'expense', category: '', date: TODAY });
  });

  it.each(LANGUAGES)('returns the localized staged reply (%s)', async (language) => {
    expect(await createMovementsToolFunctions(makeDeps(language)).addNewExpense({ name, amount: '4500' })).toBe(STAGED_REPLY[language]);
  });

  it.each([
    ['missing amount', { name }],
    ['spoken amount', { name, amount: 'cuatro mil' }],
    ['missing name', { amount: '4500' }],
    ['short name', { name: 'P', amount: '4500' }],
    ['no params', undefined],
  ])('addNewExpense rejects %s with a ToolError, without staging', async (_label, params) => {
    const deps = makeDeps();
    const call = createMovementsToolFunctions(deps).addNewExpense(params as any);

    await expect(call).rejects.toBeInstanceOf(ToolError);
    expect(deps.stageDraft).not.toHaveBeenCalled();
  });

  it('addNewExpense reports a short error per field', async () => {
    const call = createMovementsToolFunctions(makeDeps()).addNewExpense({ name: 'Bencina' });

    await expect(call).rejects.toThrow(JSON.stringify({ status: 'error', errors: { amount: 'missing; needs digits' } }));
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

  it('newCardState starts from the values, not editing and with no errors', () => {
    expect(newCardState(values)).toEqual({ form: toDraftForm(values), editing: false, fieldErrors: {}, failure: null });
  });

  it('withCardField changes the field and clears only its error', () => {
    const card = { ...newCardState(values), fieldErrors: { name: 'tooShort' as const, date: 'invalid' as const } };
    const changed = withCardField(card, 'name', 'Farmacia');
    expect(changed.form).toEqual({ ...card.form, name: 'Farmacia' });
    expect(changed.fieldErrors).toEqual({ date: 'invalid' });
  });

  it('withSaveFailure marks the invalid fields and opens the edit form', () => {
    const fieldErrors = { amount: 'invalid' as const };
    expect(withSaveFailure(newCardState(values), { ok: false, reason: 'invalid', fieldErrors })).toEqual({
      ...newCardState(values),
      failure: 'invalid',
      fieldErrors,
      editing: true,
    });
  });

  it('withSaveFailure keeps the card as it was when the save itself failed', () => {
    expect(withSaveFailure(newCardState(values), { ok: false, reason: 'saveFailed' })).toEqual({
      ...newCardState(values),
      failure: 'saveFailed',
    });
  });

  it('withCard changes only the card', () => {
    expect(withCard(review, (card) => ({ ...card, editing: true }))).toEqual({
      ...review,
      card: { ...review.card, editing: true },
    });
  });

  it('draftFailure returns an error code per invalid field of a ZodError', () => {
    const err = new ZodError([
      { code: 'custom', path: ['name'], message: 'x', input: 'P' },
      { code: 'custom', path: ['date'], message: 'y', input: 'ayer' },
      { code: 'custom', path: ['id'], message: 'z', input: 1 },
      { code: 'custom', path: [0], message: 'w', input: 1 },
    ] as any);

    expect(draftFailure(err)).toEqual({ ok: false, reason: 'invalid', fieldErrors: { name: 'tooShort', date: 'invalid' } });
  });

  it('toDraftForm shows the amount as digits', () => {
    expect(toDraftForm(values)).toEqual({ name: 'Almuerzo', amount: '4500', category: '', date: '2026-11-25' });
  });

  it('editedDraftValues saves the edited values with the staged type', () => {
    const form = { name: 'Farmacia', amount: '8000', category: 'Salud', date: '2026-11-20' };
    expect(editedDraftValues(values, form)).toEqual({
      ok: true,
      values: { name: 'Farmacia', amount: 8000, type: 'expense', category: 'Salud', date: '2026-11-20' },
    });
  });

  it.each([
    ['', 'empty'],
    ['0', 'zero'],
    ['8.000', 'invalid'],
    ['-8000', 'invalid'],
  ])('editedDraftValues reports amount %p as %s', (amount, amountError) => {
    const form = { ...toDraftForm(values), category: 'Comida', amount };
    expect(editedDraftValues(values, form)).toEqual({ ok: false, fieldErrors: { amount: amountError } });
  });

  it('editedDraftValues reports the other invalid fields along with the amount', () => {
    const result = editedDraftValues(values, { ...toDraftForm(values), name: 'P', category: 'Comida', amount: '' });
    expect(result).toEqual({ ok: false, fieldErrors: { name: 'tooShort', amount: 'empty' } });
  });

  it.each([
    ['4500', '4500'],
    ['4.500', '4500'],
    ['$ 4.500', '4500'],
    ['-12', '12'],
    ['abc', ''],
    ['', ''],
  ])('amountFieldText keeps only the digits of %p', (typed, kept) => {
    expect(amountFieldText(typed)).toBe(kept);
  });

  it('reviewedDraftValues keeps the staged name and amount and takes the picked category and date', () => {
    const form = { name: 'ignored', amount: '1', category: 'Comida', date: '2026-11-20' };
    expect(reviewedDraftValues(values, form)).toEqual({ ...values, category: 'Comida', date: '2026-11-20' });
  });

  it.each([new Error('disk full'), 'boom'])('draftFailure reports %p as a save failure without its text', (err) => {
    expect(draftFailure(err)).toEqual({ ok: false, reason: 'saveFailed' });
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
    expect(normalizeModelAmount(value)).toEqual({ ok: true, value: 4500 });
  });

  it('reads several thousands dots', () => {
    expect(normalizeModelAmount('$1.234.500')).toEqual({ ok: true, value: 1234500 });
  });

  it.each([[undefined], [null], [''], ['  '], ['$']])('%p -> empty', (value) => {
    expect(normalizeModelAmount(value)).toEqual({ ok: false, error: 'empty' });
  });

  it.each([[0], [-0], ['0'], ['$ 0']])('%p -> zero', (value) => {
    expect(normalizeModelAmount(value)).toEqual({ ok: false, error: 'zero' });
  });

  it.each([
    ['45,5'],
    ['45.50'],
    [45.5],
    ['4.5'],
    ['4,500'],
    ['cuatro mil'],
    ['9 mil'],
    ['4500abc'],
    ['--4500'],
    ['4 500'],
    ['4 5 0 0'],
    ['1e3'],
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
    expect(normalizeModelAmount(value)).toEqual({ ok: false, error: 'invalid' });
  });
});
