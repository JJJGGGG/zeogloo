import { parseNewMovement } from '@/features/movements/model';
import { queryKeys } from '@/hooks/queryKeys';
import type { ServicesContext } from '@/hooks/services';
import { addNewExpenseTurn, requestAt, scriptedLLM, type ScriptedTurn } from '@/test/fake-llm';
import { agentWrapper, fakeSpeechToText } from '@/test/agent-providers';
import { QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ContextType } from 'react';
import { ZodError } from 'zod';
import { useVoiceAgent } from './hooks';
import { buildMovementsSystemPrompt, type ChatItem, type DraftValues } from './model';

let mockOnRecorded: (audio: ArrayBuffer) => Promise<void>;

// The recorder is native: the test hands a buffer to the screen's callback, as the real hook does.
jest.mock('@/utils/audio/use-microphone-recording', () => ({
  useMicrophoneRecording: (onRecorded: (audio: ArrayBuffer) => Promise<void>) => {
    mockOnRecorded = onRecorded;
    return [async () => {}, async () => {}, false];
  },
}));

// The movement service's record, stubbed to control what saving returns or throws.
const register = jest.fn();
const services = { movements: { list: async () => [], record: register } } as unknown as ContextType<typeof ServicesContext>;
// What the user saves from the card (they picked the category there).
const values = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: 'Comida', date: '2026-11-25' };
// What the agent stages: no category, today's date.
const staged = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: '', date: '2026-11-25' };

// Only Date is faked, so "today" is 2026-11-25; timers stay real.
const REAL_TIMERS = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate',
  'nextTick', 'queueMicrotask', 'hrtime', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback'] as const;

let queryClient: QueryClient;

async function setup(turns: ScriptedTurn[], transcript = 'gasté 4500 en almuerzo') {
  const llm = scriptedLLM(turns);
  const speechToText = fakeSpeechToText(transcript);
  queryClient = new QueryClient();
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  const hook = await renderHook(() => useVoiceAgent(), {
    wrapper: agentWrapper({ askLLM: llm.askLLM, speechToText, queryClient, services }),
  });
  return { ...llm, hook, invalidate, speechToText };
}

const record = () => act(() => mockOnRecorded(new ArrayBuffer(8)));

const draftsIn = (chat: ChatItem[]) => chat.flatMap((item) => (item.kind === 'draft' ? [item.draft] : []));
const messagesIn = (chat: ChatItem[]) => chat.flatMap((item) => (item.kind === 'message' ? [item.message] : []));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 10, 25, 12), doNotFake: [...REAL_TIMERS] });
  register.mockReset();
});

// Cached queries hold gc timers that keep a single-file Jest run from exiting.
afterEach(async () => {
  queryClient?.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
  await require('expo-sqlite/kv-store').default.clear();
});

describe('useVoiceAgent', () => {
  it('stages a draft (no category, today) without writing to the DB, and shows the exchange', async () => {
    const { hook, requests } = await setup([addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' })]);

    await record();

    expect(hook.result.current.chat).toEqual([
      { kind: 'message', message: { role: 'user', content: 'gasté 4500 en almuerzo' } },
      { kind: 'message', message: { role: 'assistant', content: 'Revisa el gasto y confírmalo.' } },
      { kind: 'draft', draft: expect.objectContaining({ id: 1, status: 'review', values: staged }) },
    ]);
    expect(hook.result.current.phase).toBe('idle');
    expect(requests).toHaveLength(1);
    expect(register).not.toHaveBeenCalled();
  });

  it('never sends the draft or earlier exchanges, and marks the draft open until saved', async () => {
    register.mockResolvedValue({ id: 1, ...values });
    const { hook, requests } = await setup([addNewExpenseTurn({ name: 'Almuerzo', amount: '4500' }), { text: 'ok' }]);

    expect(hook.result.current.draftOpen).toBe(false);
    await record();
    expect(hook.result.current.draftOpen).toBe(true);

    await act(async () => {
      await hook.result.current.confirmDraft(1, values);
    });
    expect(hook.result.current.draftOpen).toBe(false);
    await record();
    expect(requestAt(requests, 1).messages).toHaveLength(2);
    expect(requestAt(requests, 1).messages[0]?.content).not.toMatch(/Almuerzo/);
  });

  it('uses the language setting at the moment of each recording', async () => {
    const { requests, speechToText } = await setup([{ text: 'Hola' }, { text: 'Hi' }]);

    await record();
    await require('expo-sqlite/kv-store').default.setItem('language', 'en');
    await record();

    expect(speechToText.transcribe).toHaveBeenLastCalledWith(expect.any(ArrayBuffer), 'en');
    expect(requestAt(requests, 1).messages[0]?.content).toBe(buildMovementsSystemPrompt('en'));
  });

  it('confirmDraft saves and refreshes the movement list', async () => {
    register.mockResolvedValue({ id: 7, ...values });
    const { hook, invalidate } = await setup([addNewExpenseTurn(values)]);
    await record();

    let result: any;
    await act(async () => {
      result = await hook.result.current.confirmDraft(1, values);
    });

    expect(result).toEqual({ ok: true });
    expect(register).toHaveBeenCalledWith(values);
    expect(draftsIn(hook.result.current.chat)).toEqual([expect.objectContaining({ id: 1, status: 'saved', values: { id: 7, ...values } })]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.movements.all });
  });

  it('confirmDraft returns the field errors of a ZodError and goes back to review', async () => {
    register.mockRejectedValue(new ZodError([{ code: 'custom', path: ['name'], message: 'x', input: 'P' }] as any));
    const { hook } = await setup([addNewExpenseTurn(values)]);
    await record();

    let result: any;
    await act(async () => {
      result = await hook.result.current.confirmDraft(1, { ...values, name: 'P' });
    });

    expect(result).toEqual({ ok: false, reason: 'invalid', fieldErrors: { name: 'tooShort' } });
    expect(draftsIn(hook.result.current.chat)[0]?.status).toBe('review');
  });

  // record runs the real validation and "saves" only what passes it (service.test.ts checks nothing is stored).
  it.each(['', '.', '  ', null])('confirmDraft never saves an empty amount %p', async (amount) => {
    register.mockImplementation(async (input: unknown) => ({ id: 1, ...parseNewMovement(input) }));
    const { hook } = await setup([addNewExpenseTurn(values)]);
    await record();

    let result: any;
    await act(async () => {
      // Bypasses DraftValues on purpose: the validation must reject amounts the type would forbid.
      result = await hook.result.current.confirmDraft(1, { ...values, amount } as unknown as DraftValues);
    });

    expect(result).toEqual({ ok: false, reason: 'invalid', fieldErrors: { amount: 'invalid' } });
    expect(draftsIn(hook.result.current.chat)[0]?.status).toBe('review');
  });

  it('confirmDraft reports other errors as a save failure and logs them', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const err = new Error('disk full');
    register.mockRejectedValue(err);
    const { hook } = await setup([addNewExpenseTurn(values)]);
    await record();

    let result: any;
    await act(async () => {
      result = await hook.result.current.confirmDraft(1, values);
    });

    expect(result).toEqual({ ok: false, reason: 'saveFailed' });
    expect(log).toHaveBeenCalledWith('Failed to save the draft:', err);
    expect(draftsIn(hook.result.current.chat)[0]?.status).toBe('review');
    log.mockRestore();
  });

  it('keeps a resolved card where it was and adds the new one below', async () => {
    const turn = addNewExpenseTurn({ name: 'Almuerzo', amount: '4500' });
    const { hook } = await setup([turn, turn]);
    await record();
    await act(async () => hook.result.current.discardDraft(1));
    await record();

    expect(hook.result.current.chat.map((item) => (item.kind === 'draft' ? item.draft.status : item.message.role))).toEqual([
      'user', 'assistant', 'discarded', 'user', 'assistant', 'review',
    ]);
  });

  it('discardDraft marks the draft discarded', async () => {
    const { hook } = await setup([addNewExpenseTurn(values)]);
    await record();

    await act(async () => hook.result.current.discardDraft(1));
    expect(draftsIn(hook.result.current.chat)[0]?.status).toBe('discarded');
    expect(hook.result.current.draftOpen).toBe(false);
  });

  it('streams tokens into partialAnswer and clears it at the end', async () => {
    let finish!: () => void;
    const askLLM = jest.fn(async (_m: unknown, _t: unknown, onToken?: (token: { content?: string }) => void) => {
      onToken?.({ content: 'Ho' });
      await new Promise<void>((resolve) => (finish = resolve));
      return { text: 'Hola' };
    });
    queryClient = new QueryClient();
    const hook = await renderHook(() => useVoiceAgent(), {
      wrapper: agentWrapper({ askLLM: askLLM as any, speechToText: fakeSpeechToText('hola'), queryClient, services }),
    });

    let pending!: Promise<void>;
    await act(async () => {
      pending = mockOnRecorded(new ArrayBuffer(8));
    });
    expect(hook.result.current.partialAnswer).toBe('Ho');
    expect(hook.result.current.phase).toBe('processing');

    await act(async () => {
      finish();
      await pending;
    });
    expect(hook.result.current.partialAnswer).toBe('');
  });

  it('shows the error when the model fails, keeps the transcript and clears it on dismiss', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { hook, askLLM } = await setup([{ text: 'ok' }], 'x');
    askLLM.mockRejectedValueOnce(new Error('Agent is being used.'));

    await record();

    expect(hook.result.current.phase).toBe('error');
    expect(hook.result.current.error).toEqual(new Error('Agent is being used.'));
    expect(messagesIn(hook.result.current.chat)).toEqual([{ role: 'user', content: 'x' }]);
    expect(hook.result.current.partialAnswer).toBe('');

    await act(async () => hook.result.current.dismissError());
    expect(hook.result.current.phase).toBe('idle');
    expect(hook.result.current.error).toBeNull();
  });

  it('shows a transcription error without calling the model', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { hook, askLLM, speechToText } = await setup([{ text: 'x' }]);
    speechToText.transcribe.mockRejectedValueOnce(new Error('boom'));

    await record();

    expect(hook.result.current.phase).toBe('error');
    expect(hook.result.current.error).toEqual(new Error('boom'));
    expect(hook.result.current.chat).toEqual([]);
    expect(askLLM).not.toHaveBeenCalled();
  });

});
