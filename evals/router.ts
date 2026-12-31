import type { ToolCall, ToolDefinition } from '@/features/agent/model';

export type Category = 'expense' | 'other';

// A country's own name, apart so a country setting can fill it later. The examples aren't covered.
const TRANSPORT_CARD = 'bip';

// How the model gives its answer: a call to `route`, the bare category, or a short reason and then the category.
export const ANSWER_FORMATS = ['tool', 'word', 'reason'] as const;
export type AnswerFormat = (typeof ANSWER_FORMATS)[number];

const OPENINGS: Record<AnswerFormat, string> = {
  tool: 'On each message, you must call the route tool and sort into which of the available categories the message must go.',
  word: 'Sort each message into one of the categories. Answer with the category only.',
  reason: 'Sort each message into one of the categories. Answer with a reason of a few words, then the category.',
};

const RULES = `The categories are: expense / other.

expense:
- The user spent, paid or lost money, or had money stolen or charged.
- The user asks to record an expense, even with no item or price.
- What something cost the user, told in the past tense, is money already spent, even if they don't say they paid.
- No indirect spending: if something happened that might make the user pay later, but they haven't mentioned spending or losing any money, choose other.
- Money put where it can't be taken back out, such as a transport card (the ${TRANSPORT_CARD}), phone credit or a gift card, is also an expense.`;

const OTHER_RULES = `other: every other message, including:
- income
- saving money
- planned purchases
- repeating expenses
- changing or deleting a record
- questions about their money
- prices or numbers when nothing was paid
- greetings, noise and anything else`;

// Each message with why it falls in its category.
const EXAMPLES: Record<Category, [message: string, reason: string][]> = {
  expense: [
    ['me compré un jarabe por seis mil', 'bought something'],
    ['el estacionamiento costó cuatro mil', 'it already cost them, so it was paid'],
    ['de los diez mil que traía, dejé tres mil en el almacén', 'part of their money stayed at a shop'],
    ['puse cinco mil para el regalo de la oficina', 'gave money for something'],
    ['le metí ocho mil de saldo a la tarjeta del metro', "the money can't be taken back out"],
    ['anótame un gasto', 'asks to record one, details can come later'],
  ],
  other: [
    ['se me rompió la pantalla del celular', 'may cost money later, none mentioned yet'],
    ['mi tía me mandó un pastel', 'received it, paid nothing'],
    ['la mesa pesa cuarenta kilos', 'the number is a weight, not money'],
    ['el libro cuesta doce mil en la librería', 'a listed price, nothing paid'],
    ['quiero juntar plata para un computador', 'money to keep, not spent'],
    ['borra lo último que anoté', 'about a record, not new spending'],
  ],
};

// An example reads as the answer the model has to give.
const EXAMPLE_LINES: Record<AnswerFormat, (message: string, category: Category, reason: string) => string> = {
  tool: (message, category, reason) => `- '${message}' → ${category} (${reason})`,
  word: (message, category) => `- '${message}' → ${category}`,
  reason: (message, category, reason) => `- '${message}'\nReason: ${reason}\nCategory: ${category}`,
};

export function routerPrompt(format: AnswerFormat): string {
  const examples = (category: Category) =>
    [`Examples of ${category}:`, ...EXAMPLES[category].map(([message, reason]) => EXAMPLE_LINES[format](message, category, reason))].join('\n');
  return [OPENINGS[format], RULES, examples('expense'), OTHER_RULES, examples('other')].join('\n\n');
}

// Off for the router: the prompt ends with `other` examples, so a penalty on recent words may mark `other`
// down when the category is picked.
export const ROUTER_PENALTIES = { repeat_penalty: 1, frequency_penalty: 0, presence_penalty: 0 };

const CATEGORY_RULE = '("expense" | "other")';

/** The GBNF grammar the answer must match; the tool call brings its own. It blocks thinking. */
export const ROUTER_GRAMMARS: Record<AnswerFormat, string | undefined> = {
  tool: undefined,
  word: `root ::= ${CATEGORY_RULE}`,
  reason: `root ::= "Reason: " [^\\n]{1,120} "\\nCategory: " ${CATEGORY_RULE}`,
};

// Cast: the app's tool type has no `required`, which the model must see here.
export const ROUTER_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'route',
      description: 'Says which category the message is.',
      parameters: { type: 'object', properties: { category: { type: 'string', enum: ['expense', 'other'] } }, required: ['category'] },
    },
  },
] as unknown as readonly ToolDefinition[];

// Only the expense cases are expenses: what isn't built yet (`future`) is `other` for now.
export const expectedCategory = (feature: string): Category => (feature === 'expense' ? 'expense' : 'other');

/** The category the model chose, or null when its answer holds no valid one. */
export function chosenCategory(calls: ToolCall[] | undefined): Category | null {
  const call = calls?.find((c) => c.function.name === 'route');
  if (!call) return null;
  try {
    const args = call.function.arguments;
    const { category } = typeof args === 'string' ? JSON.parse(args) : args;
    return category === 'expense' || category === 'other' ? category : null;
  } catch {
    return null;
  }
}

/** The category a grammar-bound answer ends with, or null when it holds none. */
export function categoryInText(text: string): Category | null {
  const match = /(?:^|\nCategory: )(expense|other)$/.exec(text.trim());
  return (match?.[1] as Category | undefined) ?? null;
}
