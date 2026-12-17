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

  it('passes each request to the request log before the completion', async () => {
    const context = fakeContext();

    await createLlamaLanguageModel(context).ask(messages, tools);

    expect(logAgentRequest).toHaveBeenCalledWith(context, messages, tools);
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
