import type { LlamaContext, NativeCompletionResult } from 'llama.rn';

/** The part of llama.rn's context a replacement may use. */
type CompletionContext = Pick<LlamaContext, 'getFormattedChat'>;

/** Runs each model call, so a build variant can wrap or skip it. The normal app only runs it. */
export async function runCompletion(
  _context: CompletionContext,
  _messages: readonly object[],
  _grammar: string,
  complete: () => Promise<NativeCompletionResult>,
): Promise<NativeCompletionResult> {
  return complete();
}
