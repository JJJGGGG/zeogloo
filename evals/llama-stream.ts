// Reads llama-server's streamed answer (server-sent events) back into the text a
// non-streamed request returns, handing each piece on as it arrives.

export type OnDelta = (text: string) => void;

const DATA_PREFIX = 'data: ';

export async function readStreamedText(chunks: AsyncIterable<Uint8Array>, onDelta: OnDelta): Promise<string> {
  const decoder = new TextDecoder();
  let text = '';
  const addLine = (line: string) => {
    const piece = contentIn(line);
    if (!piece) return;
    text += piece;
    onDelta(piece);
  };
  // A chunk can end in the middle of a line, so the rest waits for the next one.
  let pending = '';
  for await (const chunk of chunks) {
    const lines = (pending + decoder.decode(chunk, { stream: true })).split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) addLine(line.trim());
  }
  addLine(pending.trim());
  return text;
}

// The answer's text in one line of the stream, if it holds any.
function contentIn(line: string): string | undefined {
  if (!line.startsWith(DATA_PREFIX) || line === `${DATA_PREFIX}[DONE]`) return undefined;
  const event = JSON.parse(line.slice(DATA_PREFIX.length));
  if (event.error) throw new Error(`llama-server: ${JSON.stringify(event.error)}`);
  return event.choices?.[0]?.delta?.content ?? undefined;
}
