import type { LlamaContext } from 'llama.rn';

/** The part of llama.rn's context a request log may use. */
type RequestLogContext = Pick<LlamaContext, 'getFormattedChat'>;

/** Receives each request before it goes to the model. The normal app logs nothing. */
export async function logAgentRequest(
  _context: RequestLogContext,
  _messages: readonly object[],
  _tools: readonly object[],
  _thinking: boolean,
): Promise<void> {}
