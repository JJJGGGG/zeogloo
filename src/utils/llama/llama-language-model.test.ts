import { createLlamaLanguageModel } from './llama-language-model';
import { runCompletion } from './run-completion';

jest.mock('./run-completion', () => ({
  runCompletion: jest.fn((_context, _messages, _grammar, complete: () => unknown) => complete()),
}));

jest.mock('./prompt-states', () => ({
  createPromptStates: jest.fn(() => ({ prepare: jest.fn(), load: mockLoadState })),
}));

const mockLoadState = jest.fn();
const messages = [{ role: 'user', content: 'hola' }];
const grammar = 'root ::= "a"';

function fakeContext(completion: jest.Mock = jest.fn(async () => ({ text: 'Hola' }))) {
  return { completion, getFormattedChat: jest.fn() } as any;
}

describe('createLlamaLanguageModel', () => {
  beforeEach(() => mockLoadState.mockClear());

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
      n_predict: -1,
    });
  });

  it('runs each completion through runCompletion, with the request', async () => {
    const context = fakeContext();

    await createLlamaLanguageModel(context).ask(messages, grammar);

    expect(runCompletion).toHaveBeenCalledWith(context, messages, grammar, expect.any(Function));
  });

  it("loads the prompt's state before the completion", async () => {
    const context = fakeContext();

    await createLlamaLanguageModel(context).ask(messages, grammar);

    expect(mockLoadState).toHaveBeenCalledWith(messages);
    expect(mockLoadState.mock.invocationCallOrder[0]).toBeLessThan(context.completion.mock.invocationCallOrder[0]);
  });

  it('rejects a second call while one is running, and accepts calls again after it ends', async () => {
    let finish!: () => void;
    const context = fakeContext(
      jest.fn((_params: any) => new Promise<any>((resolve) => (finish = () => resolve({ text: 'ok' })))),
    );
    const model = createLlamaLanguageModel(context);

    const first = model.ask(messages, grammar);
    await expect(model.ask(messages, grammar)).rejects.toThrow('Agent is being used.');
    await new Promise((resolve) => setImmediate(resolve));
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
