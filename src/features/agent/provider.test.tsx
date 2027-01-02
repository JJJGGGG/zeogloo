import { act, render, renderHook, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { useAgentState } from './agent-context';
import { EXPENSE_PROMPT, ROUTER_PROMPT } from './model';
import { AgentProvider, useNativeModel } from './provider';

const mockPrepare = jest.fn();

// The native loaders and the llama adapter are the edges; the provider between them runs for real.
jest.mock('@/utils/whisper/load-whisper-model', () => ({ loadWhisperModel: jest.fn(async () => ({ release: jest.fn() })) }));
jest.mock('@/utils/whisper/whisper-speech-to-text', () => ({ createWhisperSpeechToText: jest.fn(() => ({})) }));
jest.mock('@/utils/llama/load-llama-model', () => ({ loadLlamaModel: jest.fn(async () => ({ release: jest.fn() })) }));
jest.mock('@/utils/llama/llama-language-model', () => ({
  createLlamaLanguageModel: jest.fn(() => ({ ask: jest.fn(), prepare: mockPrepare })),
}));

// Releasing native contexts is what this hook is for, so the engines here are plain objects.
function deferredModel() {
  let resolve!: () => void;
  let reject!: (err: Error) => void;
  const release = jest.fn();
  const loaded = { engine: { name: 'engine' }, release };
  let report!: Parameters<Parameters<typeof useNativeModel>[1]>[0];
  const load = jest.fn(
    (given: typeof report) =>
      new Promise<typeof loaded>((res, rej) => {
        report = given;
        report.downloadProgress(40);
        resolve = () => res(loaded);
        reject = rej;
      }),
  );
  return { load, release, report: () => report, resolve: () => resolve(), reject: (err: Error) => reject(err) };
}

describe('useNativeModel', () => {
  it('reports the download progress, then the engine once loaded', async () => {
    const model = deferredModel();
    const hook = await renderHook(() => useNativeModel('Whisper', model.load));

    expect(hook.result.current.status).toEqual({ isReady: false, failed: false, downloadProgress: 40, loadProgress: 0, preparing: null });
    expect(hook.result.current.engine).toBeNull();

    await act(async () => model.resolve());
    expect(hook.result.current.status.isReady).toBe(true);
    expect(hook.result.current.engine).toEqual({ name: 'engine' });
  });

  it('reports the load progress, and what a loaded model is preparing until it is ready', async () => {
    const model = deferredModel();
    const hook = await renderHook(() => useNativeModel('Qwen', model.load));

    await act(async () => model.report().loadProgress(60));
    expect(hook.result.current.status.loadProgress).toBe(60);
    await act(async () => model.report().preparing({ current: 1, total: 2 }));
    expect(hook.result.current.status.preparing).toEqual({ current: 1, total: 2 });

    await act(async () => model.resolve());
    expect(hook.result.current.status).toMatchObject({ isReady: true, preparing: null });
  });

  it('reports a load failure without its text and logs it with the step name', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const model = deferredModel();
    const hook = await renderHook(() => useNativeModel('Whisper', model.load));
    const err = new Error('no space left');

    await act(async () => model.reject(err));

    expect(hook.result.current.status).toEqual({ isReady: false, failed: true, downloadProgress: 40, loadProgress: 0, preparing: null });
    expect(log).toHaveBeenCalledWith('Failed to load Whisper:', err);
    jest.restoreAllMocks();
  });

  it('releases the model on unmount', async () => {
    const model = deferredModel();
    const hook = await renderHook(() => useNativeModel('Whisper', model.load));
    await act(async () => model.resolve());

    await act(async () => hook.unmount());

    expect(model.release).toHaveBeenCalledTimes(1);
  });

  it('releases a model that finishes loading after unmount', async () => {
    const model = deferredModel();
    const hook = await renderHook(() => useNativeModel('Whisper', model.load));

    await act(async () => hook.unmount());
    expect(model.release).not.toHaveBeenCalled();
    await act(async () => model.resolve());

    expect(model.release).toHaveBeenCalledTimes(1);
  });
});

function LanguageStatus() {
  const { language } = useAgentState().models;
  return <Text>{language.isReady ? 'ready' : 'not ready'}</Text>;
}

describe('AgentProvider', () => {
  it("prepares both agents' prompts before the language model is ready", async () => {
    let finish!: () => void;
    mockPrepare.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));

    await render(
      <AgentProvider>
        <LanguageStatus />
      </AgentProvider>,
    );

    expect(mockPrepare).toHaveBeenCalledWith([ROUTER_PROMPT, EXPENSE_PROMPT], expect.any(Function));
    expect(screen.getByText('not ready')).toBeTruthy();

    await act(async () => finish());
    expect(screen.getByText('ready')).toBeTruthy();
  });
});
