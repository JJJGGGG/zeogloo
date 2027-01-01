import { appendFileSync, writeFileSync } from 'node:fs';
import type { DraftValues } from '@/features/agent/model';
import type { Check } from './agent-checks';
import type { OnDelta } from './llama-stream';

// The conversations of a run as they happen, in a file to follow with `tail -F`.

type End = { reply: string; staged?: DraftValues; error?: string; seconds: number };

export type LiveLog = ReturnType<typeof createLiveLog>;

export function createLiveLog(file: string) {
  writeFileSync(file, '');
  const write = (text: string) => appendFileSync(file, text);
  // Whether an answer is being written, so its label is written once.
  let answering = false;

  const delta: OnDelta = (text) => {
    if (!answering) write('\nANSWER: ');
    answering = true;
    write(text);
  };

  return {
    delta,
    /** Ends the answer being streamed, so the next one gets its own label. */
    next() {
      answering = false;
    },
    // A line of its own, for a run that stages no card.
    line(text: string) {
      answering = false;
      write(`\n${text}`);
    },
    start(title: string, input: string) {
      answering = false;
      write(`\n\n===== ${title}\nUSER: ${input}`);
    },
    end(checks: Check[], { reply, staged, error, seconds }: End) {
      const failed = checks.filter((ch) => !ch.pass).map((ch) => ch.why);
      write(`\nREPLY: ${error ?? reply}`);
      write(`\nCARD: ${staged ? JSON.stringify({ name: staged.name, amount: staged.amount }) : 'none'}`);
      write(`\n${failed.length ? `FAIL: ${failed.join('; ')}` : 'PASS'} (${seconds.toFixed(1)} s)`);
    },
  };
}
