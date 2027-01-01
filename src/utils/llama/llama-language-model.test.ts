import { createLlamaLanguageModel } from './llama-language-model';
import { logAgentRequest } from './request-log';

jest.mock('./request-log', () => ({ logAgentRequest: jest.fn(async () => {}) }));

const messages = [{ role: 'user', content: 'hola' }];
const tools = [{ type: 'function', function: { name: 'echo' } }];

function fakeContext(completion: jest.Mock = jest.fn(async () => ({ text: 'Hola' }))) {
  return { completion, getFormattedChat: jest.fn() } as any;
}

describe('createLlamaLanguageModel', () => {
  it('sends the messages and tools with the phone settings', async () => {
    const context = fakeContext();

    await expect(createLlamaLanguageModel(context).ask(messages, tools)).resolves.toEqual({ text: 'Hola' });

    expect(context.completion).toHaveBeenCalledWith(
      expect.objectContaining({
        messages,
        tools,
        tool_choice: 'auto',
        enable_thinking: false,
        thinking_budget_tokens: 1024,
        temperature: 0.2,
        penalty_repeat: 1.05,
        penalty_freq: 0.25,
        penalty_present: 0.2,
      }),
      expect.any(Function),
    );
  });

  it('sends a grammar in place of the tools, without repetition penalties', async () => {
    const context = fakeContext();

    await createLlamaLanguageModel(context).ask(messages, tools, undefined, { grammar: 'root ::= "a"', thinking: true });

    const params = context.completion.mock.calls[0][0];
    expect(params).toMatchObject({ grammar: 'root ::= "a"', penalty_repeat: 1, penalty_freq: 0, penalty_present: 0 });
    expect(params).not.toHaveProperty('tools');
    expect(params).not.toHaveProperty('tool_choice');
    expect(params.enable_thinking).toBe(false);
  });

  it('turns thinking on only for a call that asks for it', async () => {
    const context = fakeContext();
    const model = createLlamaLanguageModel(context);

    await model.ask(messages, tools, undefined, { thinking: true });
    await model.ask(messages, tools);

    expect(context.completion.mock.calls.map(([params]: any[]) => params.enable_thinking)).toEqual([true, false]);
  });

  it('keeps the reasoning out of the text of a thinking answer', async () => {
    const context = fakeContext(jest.fn(async () => ({ text: 'pagó quince mil</think>Listo', content: 'Listo' })));

    await expect(createLlamaLanguageModel(context).ask(messages, tools, undefined, { thinking: true })).resolves.toMatchObject({
      text: 'Listo',
    });
  });

  it('answers with no text when thinking left no parsed answer', async () => {
    const context = fakeContext(jest.fn(async () => ({ text: 'pagó quince mil' })));

    await expect(createLlamaLanguageModel(context).ask(messages, tools, undefined, { thinking: true })).resolves.toMatchObject({
      text: '',
    });
  });

  it('passes each request to the request log before the completion', async () => {
    const context = fakeContext();

    await createLlamaLanguageModel(context).ask(messages, tools);

    expect(logAgentRequest).toHaveBeenCalledWith(context, messages, { tools, tool_choice: 'auto' }, false);
    expect(jest.mocked(logAgentRequest).mock.invocationCallOrder[0]).toBeLessThan(context.completion.mock.invocationCallOrder[0]);
  });

  it('forwards streamed tokens', async () => {
    const context = fakeContext(
      jest.fn(async (_params: any, onToken?: (data: any) => void) => {
        onToken?.({ token: 'Ho', content: 'Ho' });
        return { text: 'Hola' } as any;
      }),
    );
    const onToken = jest.fn();

    await createLlamaLanguageModel(context).ask(messages, tools, onToken);

    expect(onToken).toHaveBeenCalledWith({ token: 'Ho', content: 'Ho' });
  });

  it('rejects a second call while one is running, and accepts calls again after it ends', async () => {
    let finish!: () => void;
    const context = fakeContext(
      jest.fn((_params: any, _onToken?: (data: any) => void) => new Promise<any>((resolve) => (finish = () => resolve({ text: 'ok' })))),
    );
    const model = createLlamaLanguageModel(context);

    const first = model.ask(messages, tools);
    await expect(model.ask(messages, tools)).rejects.toThrow('Agent is being used.');
    await Promise.resolve();
    finish();
    await first;

    context.completion.mockResolvedValueOnce({ text: 'again' });
    await expect(model.ask(messages, tools)).resolves.toEqual({ text: 'again' });
  });

  it('frees the model when a completion fails', async () => {
    const context = fakeContext(jest.fn().mockRejectedValueOnce(new Error('native crash')).mockResolvedValue({ text: 'ok' }));
    const model = createLlamaLanguageModel(context);

    await expect(model.ask(messages, tools)).rejects.toThrow('native crash');
    await expect(model.ask(messages, tools)).resolves.toEqual({ text: 'ok' });
  });
});
