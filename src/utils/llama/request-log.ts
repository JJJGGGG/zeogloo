import type { LlamaContext } from 'llama.rn';

/** The part of llama.rn's context a request log may use. */
type RequestLogContext = Pick<LlamaContext, 'getFormattedChat'>;

/** Receives each request before it goes to the model. The normal app logs nothing. */
export async function logAgentRequest(
  _context: RequestLogContext,
  _messages: readonly object[],
  // The grammar, or the tools and the tool choice, as the completion gets them.
  _shape: object,
  _thinking: boolean,
): Promise<void> {}
