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
- 'me compré un jarabe por seis mil' → expense (bought something)
- 'el estacionamiento costó cuatro mil' → expense (it already cost them, so it was paid)
- 'de los diez mil que traía, dejé tres mil en el almacén' → expense (part of their money stayed at a shop)
- 'puse cinco mil para el regalo de la oficina' → expense (gave money for something)
- 'le metí ocho mil de saldo a la tarjeta del metro' → expense (the money can't be taken back out)
- 'anótame un gasto' → expense (asks to record one, details can come later)

other: every other message, including:
- income
- saving money
- planned purchases
- repeating expenses
- changing or deleting a record
- questions about their money
- prices or numbers when nothing was paid
- greetings, noise and anything else

Examples of other:
- 'se me rompió la pantalla del celular' → other (may cost money later, none mentioned yet)
- 'mi tía me mandó un pastel' → other (received it, paid nothing)
- 'la mesa pesa cuarenta kilos' → other (the number is a weight, not money)
- 'el libro cuesta doce mil en la librería' → other (a listed price, nothing paid)
- 'quiero juntar plata para un computador' → other (money to keep, not spent)
- 'borra lo último que anoté' → other (about a record, not new spending)`;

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
