import type { AskLLM } from '@/features/agent/model';
import type { LiveLog } from './live-log';

// What the eval runners share.

export const short = (text: string, max = 90) => {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max)}…` : oneLine;
};

// Keeps every answer the model gave, even if the run fails later.
export function recordingAsk(ask: AskLLM, answers: string[], live?: LiveLog): AskLLM {
  return async (messages, grammar) => {
    live?.next();
    const result = await ask(messages, grammar);
    answers.push(result.text);
    return result;
  };
}
