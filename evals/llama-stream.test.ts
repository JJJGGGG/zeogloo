import { readStreamedText } from './llama-stream';

const event = (delta: object) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`;

// The server's bytes, cut into pieces of `size`, so lines and accented letters are split.
async function* bytes(text: string, size: number) {
  const all = new TextEncoder().encode(text);
  for (let at = 0; at < all.length; at += size) yield all.slice(at, at + size);
}

const STREAM = [event({ role: 'assistant', content: null }), event({ content: 'Café ' }), event({ content: 'Sí' }), 'data: [DONE]\n\n'].join('');

describe('readStreamedText', () => {
  it.each([3, 1000])('rebuilds the whole text from pieces of %i bytes', async (size) => {
    await expect(readStreamedText(bytes(STREAM, size), () => {})).resolves.toBe('Café Sí');
  });

  it('hands each piece on as it arrives', async () => {
    const seen: string[] = [];

    await readStreamedText(bytes(STREAM, 7), (text) => seen.push(text));

    expect(seen).toEqual(['Café ', 'Sí']);
  });

  it('throws on an error sent in the stream', async () => {
    const failed = 'data: {"error":{"message":"context full"}}\n\n';

    await expect(readStreamedText(bytes(failed, 100), () => {})).rejects.toThrow('context full');
  });
});
