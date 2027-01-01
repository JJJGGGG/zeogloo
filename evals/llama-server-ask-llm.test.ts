import { describePenalties, llamaServerAskLLM, parsePenaltyFlags } from './llama-server-ask-llm';

describe('parsePenaltyFlags', () => {
  it('changes only the penalties that were given', () => {
    expect(parsePenaltyFlags({ frequency: '0.25' })).toEqual({ frequency_penalty: 0.25 });
  });

  it('accepts the values that turn every penalty off', () => {
    expect(parsePenaltyFlags({ repeat: '1', frequency: '0', presence: '0' })).toEqual({
      repeat_penalty: 1,
      frequency_penalty: 0,
      presence_penalty: 0,
    });
  });

  it('changes nothing when no flag is given', () => {
    expect(parsePenaltyFlags({})).toEqual({});
  });

  it.each(['abc', '', '  ', 'Infinity'])('rejects "%s"', (raw) => {
    expect(() => parsePenaltyFlags({ presence: raw })).toThrow('--presence-penalty needs a number');
  });
});

describe('describePenalties', () => {
  it('lists the changed penalties for the run summary', () => {
    expect(describePenalties({ repeat_penalty: 1, presence_penalty: 0 })).toBe(', repeat_penalty 1, presence_penalty 0');
  });

  it('is empty when nothing changed', () => {
    expect(describePenalties({})).toBe('');
  });
});

describe('llamaServerAskLLM', () => {
  it('sends the messages and the grammar with the phone settings, and returns the text', async () => {
    const answer = { choices: [{ message: { content: 'Category: other' } }] };
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => answer }) as any);
    const messages = [{ role: 'user', content: 'hola' }] as const;

    await expect(llamaServerAskLLM('http://server', { seed: 7 })([...messages], 'root ::= "a"')).resolves.toEqual({ text: 'Category: other' });

    expect(JSON.parse(fetchSpy.mock.calls[0]![1]!.body as string)).toEqual({
      messages,
      grammar: 'root ::= "a"',
      seed: 7,
      chat_template_kwargs: { enable_thinking: false },
      temperature: 0.2,
      repeat_penalty: 1,
      frequency_penalty: 0,
      presence_penalty: 0,
      stream: false,
    });
    fetchSpy.mockRestore();
  });
});
