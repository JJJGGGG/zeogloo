import type { ToolCall, ToolDefinition } from '@/features/agent/model';

export type Category = 'expense' | 'other';

// A country's own name, apart so a country setting can fill it later. The examples aren't covered.
const TRANSPORT_CARD = 'bip';

export const ROUTER_PROMPT = `On each message, you must call the route tool and sort into which of the available categories the message must go.

The categories are: expense / other.

expense:
- The user spent, paid or lost money, or had money stolen or charged.
- The user asks to record an expense, even with no item or price.
- What something cost the user, told in the past tense, is money already spent, even if they don't say they paid.
- No indirect spending: if something happened that might make the user pay later, but they haven't mentioned spending or losing any money, choose other.
- Money put where it can't be taken back out, such as a transport card (the ${TRANSPORT_CARD}), phone credit or a gift card, is also an expense.

Examples of expense:
- 'me compré un jarabe por seis mil'
- 'el gasfíter me cobró treinta mil'
- 'se me cayeron cinco mil en la calle'
- 'anótame un gasto'
- 'le metí ocho mil de saldo a la tarjeta del metro'

other:
- Every other message, including greetings, noise, questions, requests, income, saving money, planned purchases, repeating expenses, changing or deleting a record, and numbers or prices when nothing was paid.

Examples of other:
- 'me duché temprano'
- 'el libro cuesta doce mil en la librería'
- 'tengo cien mil en la cuenta'
- 'la mesa pesa cuarenta kilos'
- 'al final no fui a buscar las entradas'
- 'muéstrame lo que gasté ayer'
- 'pon música'
- '¿a cuánto está el kilo de palta?'
- 'me atienden pedidos en el 6000'
- 'vi unos audífonos baratos y no los llevé'
- 'no encuentro mis anteojos'
- 'mi tía me mandó un pastel'
- '¿cuánto llevo esta semana?'
- 'borra lo último que anoté'
- 'quiero juntar plata para un computador'`;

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
