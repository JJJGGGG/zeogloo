import { createLlamaLanguageModel } from './llama-language-model';
import { logAgentRequest } from './request-log';

jest.mock('./request-log', () => ({ logAgentRequest: jest.fn(async () => {}) }));

const messages = [{ role: 'user', content: 'hola' }];
const grammar = 'root ::= "a"';

function fakeContext(completion: jest.Mock = jest.fn(async () => ({ text: 'Hola' }))) {
  return { completion, getFormattedChat: jest.fn() } as any;
}

describe('createLlamaLanguageModel', () => {
  it('sends the messages and the grammar with the phone settings', async () => {
    const context = fakeContext();

    await expect(createLlamaLanguageModel(context).ask(messages, grammar)).resolves.toEqual({ text: 'Hola' });

    expect(context.completion).toHaveBeenCalledWith({
      messages,
      grammar,
      enable_thinking: false,
      temperature: 0.2,
      penalty_repeat: 1,
      penalty_freq: 0,
      penalty_present: 0,
    });
  });

  it('passes each request to the request log before the completion', async () => {
    const context = fakeContext();

    await createLlamaLanguageModel(context).ask(messages, grammar);

    expect(logAgentRequest).toHaveBeenCalledWith(context, messages, grammar);
    expect(jest.mocked(logAgentRequest).mock.invocationCallOrder[0]).toBeLessThan(context.completion.mock.invocationCallOrder[0]);
  });

  it('rejects a second call while one is running, and accepts calls again after it ends', async () => {
    let finish!: () => void;
    const context = fakeContext(
      jest.fn((_params: any) => new Promise<any>((resolve) => (finish = () => resolve({ text: 'ok' })))),
    );
    const model = createLlamaLanguageModel(context);

    const first = model.ask(messages, grammar);
    await expect(model.ask(messages, grammar)).rejects.toThrow('Agent is being used.');
    await Promise.resolve();
    finish();
    await first;

    context.completion.mockResolvedValueOnce({ text: 'again' });
    await expect(model.ask(messages, grammar)).resolves.toEqual({ text: 'again' });
  });

  it('frees the model when a completion fails', async () => {
    const context = fakeContext(jest.fn().mockRejectedValueOnce(new Error('native crash')).mockResolvedValue({ text: 'ok' }));
    const model = createLlamaLanguageModel(context);

    await expect(model.ask(messages, grammar)).rejects.toThrow('native crash');
    await expect(model.ask(messages, grammar)).resolves.toEqual({ text: 'ok' });
  });
});
