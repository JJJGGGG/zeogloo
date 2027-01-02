import { File } from 'expo-file-system';
import { createPromptStates } from './prompt-states';

const mockFiles = new Set<string>();

jest.mock('llama.rn', () => ({ BuildInfo: { number: '1', commit: 'abc' }, initLlama: jest.fn() }));
// The hash only has to differ when its input does, so the input stands in for it.
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async (_algorithm, key: string) => encodeURIComponent(key)),
}));
jest.mock('expo-file-system', () => {
  class MockFile {
    parentDirectory: string;
    name: string;
    constructor(directory: unknown, name: string) {
      this.parentDirectory = String(directory);
      this.name = name;
    }
    get uri() {
      return this.name;
    }
    get exists() {
      return mockFiles.has(this.name);
    }
    async move(to: MockFile) {
      mockFiles.delete(this.name);
      mockFiles.add(to.name);
    }
    delete() {
      mockFiles.delete(this.name);
    }
  }
  class MockDirectory {
    create() {}
    list() {
      return [...mockFiles].map((name) => new MockFile(this, name));
    }
  }
  return { File: MockFile, Directory: MockDirectory, Paths: { document: 'docs' } };
});

function fakeContext() {
  return {
    getFormattedChat: jest.fn(async (messages: any[]) => ({ prompt: `${messages[0].content}|${messages[1].content}|end` })),
    completion: jest.fn(async () => ({})),
    saveSession: jest.fn(async (path: string) => void mockFiles.add(path)),
    loadSession: jest.fn(async (_path: string) => ({ tokens_loaded: 10 })),
  } as any;
}

const messagesFor = (prompt: string) => [{ role: 'system', content: prompt }];

beforeEach(() => {
  mockFiles.clear();
  jest.restoreAllMocks();
});

describe('createPromptStates', () => {
  it("reads each prompt's fixed part, writing nothing, and saves it", async () => {
    const context = fakeContext();

    await createPromptStates(context).prepare(['route', 'fill'], jest.fn());

    expect(context.completion.mock.calls).toEqual([[{ prompt: 'route|', n_predict: 0 }], [{ prompt: 'fill|', n_predict: 0 }]]);
    expect(mockFiles.size).toBe(2);
    expect([...mockFiles].every((name) => name.endsWith('.state'))).toBe(true);
  });

  it('skips the reading when the states are already saved, and reports saving only before it', async () => {
    const onSaving = jest.fn();
    await createPromptStates(fakeContext()).prepare(['route', 'fill'], onSaving);
    expect(onSaving.mock.calls).toEqual([[{ current: 1, total: 2 }], [{ current: 2, total: 2 }]]);
    const context = fakeContext();

    await createPromptStates(context).prepare(['route', 'fill'], onSaving);

    expect(onSaving).toHaveBeenCalledTimes(2);

    expect(context.completion).not.toHaveBeenCalled();
    expect(context.saveSession).not.toHaveBeenCalled();
  });

  it("saves a new state when a prompt changes, and deletes the old one and any unfinished file", async () => {
    await createPromptStates(fakeContext()).prepare(['old'], jest.fn());
    const [oldState = ''] = mockFiles;
    mockFiles.add('cut.state.unfinished');

    await createPromptStates(fakeContext()).prepare(['new'], jest.fn());

    expect(mockFiles.size).toBe(1);
    expect(mockFiles.has(oldState)).toBe(false);
  });

  it("loads the state of the messages' system prompt", async () => {
    const context = fakeContext();
    const states = createPromptStates(context);
    await states.prepare(['route', 'fill'], jest.fn());

    await states.load(messagesFor('fill'));

    expect(context.loadSession).toHaveBeenCalledTimes(1);
    expect(decodeURIComponent(context.loadSession.mock.calls[0][0])).toContain('fill|');
  });

  it('loads nothing for a prompt without a state', async () => {
    const context = fakeContext();

    await createPromptStates(context).load(messagesFor('route'));

    expect(context.loadSession).not.toHaveBeenCalled();
  });

  it.each([
    ['fails to load', jest.fn().mockRejectedValue(new Error('bad file'))],
    ['loads empty', jest.fn(async () => ({ tokens_loaded: 0 }))],
  ])('deletes a state that %s, so the next start makes it again', async (_case, loadSession) => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const context = { ...fakeContext(), loadSession };
    const states = createPromptStates(context);
    await states.prepare(['route'], jest.fn());

    await states.load(messagesFor('route'));
    await states.load(messagesFor('route'));

    expect(mockFiles.size).toBe(0);
    expect(loadSession).toHaveBeenCalledTimes(1);
  });

  it('only warns when a state cannot be saved', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const context = { ...fakeContext(), saveSession: jest.fn().mockRejectedValue(new Error('disk full')) };

    await expect(createPromptStates(context).prepare(['route'], jest.fn())).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('still prepares the other prompts, and deletes nothing, when one fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockFiles.add('previous.state');
    const context = fakeContext();
    context.saveSession.mockRejectedValueOnce(new Error('disk full'));

    await createPromptStates(context).prepare(['route', 'fill'], jest.fn());

    expect(mockFiles.size).toBe(2);
    expect(mockFiles.has('previous.state')).toBe(true);
  });

  it('only warns when a broken state cannot be deleted', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const context = fakeContext();
    const states = createPromptStates(context);
    await states.prepare(['route'], jest.fn());
    context.loadSession.mockRejectedValue(new Error('gone'));
    jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      throw new Error('no such file');
    });

    await expect(states.load(messagesFor('route'))).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledTimes(2);
  });
});
