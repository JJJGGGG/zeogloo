import { type AskLLM, type Message, ROUTER_GRAMMAR } from '@/features/agent/model';

/** The nth request the fake model received; fails the test with a clear message when there was none. */
export function requestAt<T>(requests: T[], n: number): T {
  const request = requests[n];
  if (request === undefined) throw new Error(`Expected request #${n}, but only ${requests.length} were sent`);
  return request;
}

/** A fake askLLM that answers by the request's grammar and records every request. */
function fakeLLM(answer: (grammar: string) => string) {
  const requests: { messages: Message[]; grammar: string }[] = [];
  const askLLM = jest.fn(async (messages: Message[], grammar: string) => {
    requests.push({ messages: structuredClone(messages), grammar });
    return { text: answer(grammar) };
  }) as jest.Mock & AskLLM;
  return { askLLM, requests };
}

type Filled = { name?: string; amount?: string };

// An empty value has no space after its colon, as the grammar writes it.
const line = (field: string, value = '') => (value ? `${field}: ${value}` : `${field}:`);

/** Routes every message to the expense agent, which answers with these values. */
export function expenseLLM({ name, amount }: Filled = {}) {
  return fakeLLM((grammar) =>
    grammar === ROUTER_GRAMMAR ? 'Reason: paid\nCategory: expense' : `Reason: paid\n${line('amount', amount)}\n${line('name', name)}`,
  );
}

/** Routes every message away from the expense agent. */
export function otherLLM() {
  return fakeLLM(() => 'Reason: a greeting\nCategory: other');
}
