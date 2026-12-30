import { readStreamedMessage } from './llama-stream';

const event = (delta: object) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`;

// The server's bytes, cut into pieces of `size`, so lines and accented letters are split.
async function* bytes(text: string, size: number) {
  const all = new TextEncoder().encode(text);
  for (let at = 0; at < all.length; at += size) yield all.slice(at, at + size);
}

const STREAM = [
  event({ role: 'assistant', content: null }),
  event({ reasoning_content: 'Pagó ' }),
  event({ reasoning_content: 'quince.' }),
  event({ content: 'Sí' }),
  event({ tool_calls: [{ index: 0, id: 'a', type: 'function', function: { name: 'addNewExpense', arguments: '{"name":' } }] }),
  event({ tool_calls: [{ index: 0, function: { arguments: '"Café"}' } }] }),
  event({ tool_calls: [{ index: 1, id: 'b', type: 'function', function: { name: 'addNewExpense', arguments: '{}' } }] }),
  'data: [DONE]\n\n',
].join('');

describe('readStreamedMessage', () => {
  it.each([3, 1000])('rebuilds the whole message from pieces of %i bytes', async (size) => {
    await expect(readStreamedMessage(bytes(STREAM, size), () => {})).resolves.toEqual({
      reasoning_content: 'Pagó quince.',
      content: 'Sí',
      tool_calls: [
        { id: 'a', type: 'function', function: { name: 'addNewExpense', arguments: '{"name":"Café"}' } },
        { id: 'b', type: 'function', function: { name: 'addNewExpense', arguments: '{}' } },
      ],
    });
  });

  it('hands each piece on as it arrives, saying what it is', async () => {
    const seen: string[] = [];

    await readStreamedMessage(bytes(STREAM, 7), (kind, text) => seen.push(`${kind}:${text}`));

    expect(seen).toEqual([
      'thinking:Pagó ',
      'thinking:quince.',
      'answer:Sí',
      'call:addNewExpense ',
      'call:{"name":',
      'call:"Café"}',
      'call:\naddNewExpense ',
      'call:{}',
    ]);
  });

  it('leaves tool_calls out of an answer without calls', async () => {
    const message = await readStreamedMessage(bytes(event({ content: 'Hola' }), 100), () => {});

    expect(message).toEqual({ content: 'Hola', reasoning_content: '' });
  });

  it('throws on an error sent in the stream', async () => {
    const failed = 'data: {"error":{"message":"context full"}}\n\n';

    await expect(readStreamedMessage(bytes(failed, 100), () => {})).rejects.toThrow('context full');
  });
});
