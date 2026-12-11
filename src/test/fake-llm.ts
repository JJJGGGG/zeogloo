import type { AskLLM, Message } from '@/features/agent/model';

/** The nth request the fake model received; fails the test with a clear message when there was none. */
export function requestAt<T>(requests: T[], n: number): T {
  const request = requests[n];
  if (request === undefined) throw new Error(`Expected request #${n}, but only ${requests.length} were sent`);
  return request;
}

type ScriptedCall = { name: string; arguments: unknown; id?: string };
export type ScriptedTurn = { text?: string; toolCalls?: ScriptedCall[] };

/**
 * A fake askLLM that replays scripted turns and records every request,
 * so tests can assert on exactly what the model would have been sent.
 */
export function scriptedLLM(turns: ScriptedTurn[]) {
  const requests: { messages: Message[]; toolNames: string[] }[] = [];
  let i = 0;

  const askLLM = jest.fn(async (messages: Message[], tools: readonly any[]) => {
    requests.push({
      messages: structuredClone(messages),
      toolNames: tools.map((t) => t.function.name),
    });
    const turn = turns[Math.min(i++, turns.length - 1)];
    if (!turn) throw new Error('scriptedLLM needs at least one turn');
    return {
      text: turn.text ?? '',
      tool_calls: turn.toolCalls?.map((c) => ({
        id: c.id,
        type: 'function' as const,
        function: { name: c.name, arguments: c.arguments },
      })),
    } as any;
  }) as jest.Mock & AskLLM;

  return { askLLM, requests };
}

/** A scripted turn where the model calls addNewExpense with these arguments. */
export function addNewExpenseTurn(args: object, id = 'c'): ScriptedTurn {
  return { toolCalls: [{ id, name: 'addNewExpense', arguments: JSON.stringify(args) }] };
}
