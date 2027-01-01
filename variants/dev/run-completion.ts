import type * as Real from '@/utils/llama/run-completion';
import type { NativeCompletionResult } from 'llama.rn';
import { devFlags } from './flags';

/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_DEV__';

/**
 * Dev: with `record`, skips the model, so a recording never stages a draft that would lock the next one; the answer
 * reads as the router's `other`, so the run ends with the fixed reply. With `log`, logs each answer and its time; at
 * `full`, also what was asked.
 */
export const runCompletion: typeof Real.runCompletion = async (context, messages, grammar, complete) => {
  if (devFlags.record) return { text: 'Reason: record\nCategory: other' } as NativeCompletionResult;
  if (!devFlags.log) return complete();

  if (devFlags.log === 'full') {
    console.log('[agent] grammar:', grammar);
    const rawPrompt = await context.getFormattedChat(messages as any, null, {
      enable_thinking: false, // llama.rn defaults to true
    });
    console.log('[agent] raw prompt:', rawPrompt);
  }
  const start = Date.now();
  const result = await complete();
  console.log(`[agent] answer (${Date.now() - start} ms):`, result.text);
  return result;
};
