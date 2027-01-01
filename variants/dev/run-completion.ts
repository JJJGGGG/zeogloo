import type * as Real from '@/utils/llama/run-completion';
import type { NativeCompletionResult } from 'llama.rn';
import { devFlags } from './flags';

/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_DEV__';

/** Where the model's time went: prompt tokens read and reused from the last call, and tokens written. */
function describeTimings({ tokens_evaluated, timings }: NativeCompletionResult): string {
  const { prompt_n, prompt_ms, predicted_n, predicted_ms } = timings;
  // The whole prompt minus what was read now; llama.rn's `cache_n` also counts the tokens written.
  const reused = tokens_evaluated - prompt_n;
  const read = `read ${prompt_n} tokens in ${Math.round(prompt_ms)} ms, reused ${reused}`;
  return `${read}, wrote ${predicted_n} in ${Math.round(predicted_ms)} ms`;
}

/**
 * Dev: with `record`, skips the model, so a recording never stages a draft that would lock the next one; the answer
 * reads as the router's `other`, so the run ends with the fixed reply. With `log`, logs each answer and its times; at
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
  const total = Date.now() - start;
  console.log(`[agent] answer (${total} ms; ${describeTimings(result)}):`, result.text);
  return result;
};
