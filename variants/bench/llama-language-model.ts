import type * as Real from '@/utils/llama/llama-language-model';
import type { NativeCompletionResult } from 'llama.rn';

/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_BENCH__';

/**
 * Bench: skips the LLM, so a recording never stages a draft that would lock the next one. Its answer reads as the
 * router's `other`, so the run ends with the fixed reply.
 */
export const createLlamaLanguageModel: typeof Real.createLlamaLanguageModel = () => ({
  ask: async () => ({ text: 'Reason: bench\nCategory: other' }) as NativeCompletionResult,
});
