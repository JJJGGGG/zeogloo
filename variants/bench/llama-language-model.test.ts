import { parseRoute } from '@/features/agent/model';
import { createLlamaLanguageModel } from './llama-language-model';

describe('bench language model', () => {
  it('answers the router with `other`, so no draft is staged', async () => {
    const { text } = await createLlamaLanguageModel({} as any).ask([], 'root ::= "a"');

    expect(parseRoute(text)).toBe('other');
  });
});
