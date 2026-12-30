// Reads llama-server's streamed answer (server-sent events) back into the message a
// non-streamed request returns, handing each piece on as it arrives.

export type DeltaKind = 'thinking' | 'answer' | 'call';
export type OnDelta = (kind: DeltaKind, text: string) => void;

export type StreamedMessage = {
  content: string;
  reasoning_content: string;
  tool_calls?: { id?: string; type: 'function'; function: { name: string; arguments: string } }[];
};

const DATA_PREFIX = 'data: ';

export async function readStreamedMessage(chunks: AsyncIterable<Uint8Array>, onDelta: OnDelta): Promise<StreamedMessage> {
  const message: StreamedMessage = { content: '', reasoning_content: '' };
  const decoder = new TextDecoder();
  // A chunk can end in the middle of a line, so the rest waits for the next one.
  let pending = '';
  for await (const chunk of chunks) {
    const lines = (pending + decoder.decode(chunk, { stream: true })).split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) addLine(message, line.trim(), onDelta);
  }
  addLine(message, pending.trim(), onDelta);
  return message;
}

function addLine(message: StreamedMessage, line: string, onDelta: OnDelta) {
  if (!line.startsWith(DATA_PREFIX) || line === `${DATA_PREFIX}[DONE]`) return;
  const event = JSON.parse(line.slice(DATA_PREFIX.length));
  if (event.error) throw new Error(`llama-server: ${JSON.stringify(event.error)}`);
  const delta = event.choices?.[0]?.delta ?? {};
  if (delta.reasoning_content) {
    message.reasoning_content += delta.reasoning_content;
    onDelta('thinking', delta.reasoning_content);
  }
  if (delta.content) {
    message.content += delta.content;
    onDelta('answer', delta.content);
  }
  for (const piece of delta.tool_calls ?? []) addCallPiece(message, piece, onDelta);
}

// A call arrives in pieces that share an index: its name first, then its arguments a few letters at a time.
function addCallPiece(message: StreamedMessage, piece: any, onDelta: OnDelta) {
  const calls = (message.tool_calls ??= []);
  let call = calls[piece.index];
  if (!call) {
    call = calls[piece.index] = { id: piece.id, type: 'function', function: { name: '', arguments: '' } };
    onDelta('call', `${calls.length > 1 ? '\n' : ''}${piece.function?.name ?? ''} `);
  }
  call.function.name += piece.function?.name ?? '';
  call.function.arguments += piece.function?.arguments ?? '';
  if (piece.function?.arguments) onDelta('call', piece.function.arguments);
}
