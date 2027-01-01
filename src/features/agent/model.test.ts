import {
  discardedDraft,
  draftFromAnswer,
  EXPENSE_PROMPT,
  expenseGrammar,
  hasOpenDraft,
  parseRoute,
  reopenedDraft,
  ROUTER_PROMPT,
  savedDraft,
  savingDraft,
  startMessages,
  type Draft,
  withCard,
  withChangedDraft,
  withMessage,
  withNewDraft,
} from './model';
import { newCardState } from '@/features/movements/model';

const TODAY = '2026-11-25';

describe('startMessages', () => {
  it('holds only the system prompt and the message', () => {
    expect(startMessages('S', 'U')).toEqual([
      { role: 'system', content: 'S' },
      { role: 'user', content: 'U' },
    ]);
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

  it('asks for a reason before the amount', () => {
    expect(expenseGrammar([])).toContain('root ::= "Reason: " [^\\n]{1,120} "\\namount:" amount');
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
    expect(draft('Reason: bought bread\namount: tres mil\nname: Pan')).toEqual({ name: 'Pan', amount: 3000, type: 'expense', category: '', date: '2026-11-25' });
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

describe('draftFromAnswer, names', () => {
  const draft = (message: string, name: string) => draftFromAnswer(`amount:\nname: ${name}`, { message, said: [], date: TODAY });

  it.each([
    ['pagué por arreglar el techo', 'Arreglo de techo'],
    ['compré un café', 'Cafe'],
    ['fui al Papa Johns', 'Pizza Papa Johns'],
  ])('keeps a name with a word said in %j: %j', (message, name) => {
    expect(draft(message, name).name).toBe(name);
  });
});
