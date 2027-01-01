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
  it('turns thinking on for a call that asks for it', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => ({ choices: [] }) }) as any);
    const ask = llamaServerAskLLM('http://server');

    await ask([], [], undefined, { thinking: true });
    await ask([], []);

    const sent = fetchSpy.mock.calls.map(([, init]) => JSON.parse(init!.body as string).chat_template_kwargs.enable_thinking);
    expect(sent).toEqual([true, false]);
    fetchSpy.mockRestore();
  });
});

describe('tool choice', () => {
  it('leaves it to the model unless a call is required', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => ({ choices: [] }) }) as any);

    await llamaServerAskLLM('http://server')([], []);
    await llamaServerAskLLM('http://server', { toolChoice: 'required' })([], []);

    expect(fetchSpy.mock.calls.map(([, init]) => JSON.parse(init!.body as string).tool_choice)).toEqual(['auto', 'required']);
    fetchSpy.mockRestore();
  });
});

describe('grammar', () => {
  it('is sent in place of the tools', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => ({ choices: [] }) }) as any);

    await llamaServerAskLLM('http://server', { grammar: 'root ::= "a"' })([], []);

    const body = JSON.parse(fetchSpy.mock.calls[0]![1]!.body as string);
    expect(body.grammar).toBe('root ::= "a"');
    expect(body).not.toHaveProperty('tools');
    expect(body).not.toHaveProperty('tool_choice');
    expect(body).toMatchObject({ repeat_penalty: 1, frequency_penalty: 0, presence_penalty: 0 });
    fetchSpy.mockRestore();
  });
});

describe('a grammar for one call', () => {
  it('replaces the one of the run', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => ({ choices: [] }) }) as any);

    await llamaServerAskLLM('http://server', { grammar: 'root ::= "run"' })([], [], undefined, { grammar: 'root ::= "call"' });

    expect(JSON.parse(fetchSpy.mock.calls[0]![1]!.body as string).grammar).toBe('root ::= "call"');
    fetchSpy.mockRestore();
  });
});
