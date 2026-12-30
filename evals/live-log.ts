import { appendFileSync, writeFileSync } from 'node:fs';
import type { DraftValues, Message } from '@/features/agent/model';
import type { Check } from './agent-checks';
import type { DeltaKind, OnDelta } from './llama-stream';

// The conversations of a run as they happen, in a file to follow with `tail -F`.

type End = { reply: string; staged?: DraftValues; error?: string; seconds: number };

// The model's calls keep their arguments as the JSON string it wrote.
const argsText = (args: unknown) => (typeof args === 'string' ? args : JSON.stringify(args));

export type LiveLog = ReturnType<typeof createLiveLog>;

export function createLiveLog(file: string) {
  writeFileSync(file, '');
  const write = (text: string) => appendFileSync(file, text);
  // What the last streamed piece was, so its label is written once.
  let kind: DeltaKind | undefined;

  const delta: OnDelta = (next, text) => {
    if (next !== kind) write(`\n${next.toUpperCase()}: `);
    kind = next;
    write(text);
  };

  return {
    delta,
    // A line of its own, for a run that stages no card.
    line(text: string) {
      kind = undefined;
      write(`\n${text}`);
    },
    start(title: string, input: string) {
      write(`\n\n===== ${title}\nUSER: ${input}`);
    },
    // Called with each request: after a call, shows the history as it goes back.
    turn(messages: Message[]) {
      kind = undefined;
      for (const m of messages.slice(2)) {
        const calls = m.tool_calls?.map((c) => `${c.function.name} ${argsText(c.function.arguments)}`).join(', ');
        write(`\nSENT BACK (${m.role}): ${m.content}${calls ? ` [calls: ${calls}]` : ''}`);
      }
    },
    end(checks: Check[], { reply, staged, error, seconds }: End) {
      const failed = checks.filter((ch) => !ch.pass).map((ch) => ch.why);
      write(`\nREPLY: ${error ?? reply}`);
      write(`\nCARD: ${staged ? JSON.stringify({ name: staged.name, amount: staged.amount }) : 'none'}`);
      write(`\n${failed.length ? `FAIL: ${failed.join('; ')}` : 'PASS'} (${seconds.toFixed(1)} s)`);
    },
  };
}
