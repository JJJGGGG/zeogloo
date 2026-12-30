import type { ToolCall, ToolDefinition } from '@/features/agent/model';

export type Category = 'expense' | 'other';

export const ROUTER_PROMPT = `You sort what the user said. Call route with the category. Do not answer the user.

expense: the user says money of theirs was paid or lost, or asks to record an expense, even with no item or price. Examples: 'me compré un jarabe por seis mil', 'el gasfíter me cobró treinta mil', 'se me cayeron cinco mil en la calle', 'anótame un gasto'.

other: anything else, including income, questions, and prices or numbers when nothing was paid. Examples: 'me duché temprano', 'el libro cuesta doce mil en la librería', 'tengo cien mil en la cuenta', 'la mesa pesa cuarenta kilos', 'al final no fui a buscar las entradas', 'muéstrame lo que gasté ayer', 'pon música'.`;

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
