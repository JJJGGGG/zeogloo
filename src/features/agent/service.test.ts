import type { Language } from '@/domain/language';
import { expenseLLM, otherLLM, requestAt } from '@/test/fake-llm';
import { createLlamaLanguageModel } from '@/utils/llama/llama-language-model';
import { createWhisperSpeechToText, type Transcription } from '@/utils/whisper/whisper-speech-to-text';
import { EXPENSE_PROMPT, expenseGrammar, OTHER_REPLY, ROUTER_GRAMMAR, ROUTER_PROMPT, STAGED_REPLY } from './model';
import { createAgentService, fillDraft, type LanguageModel, type SpeechToText } from './service';

const audio = new ArrayBuffer(8);

function setup(llm: ReturnType<typeof otherLLM>, transcript = 'gasté 4.500 en almuerzo') {
  const transcribe = jest.fn(async (_audio: ArrayBuffer, language: Language): Promise<Transcription> => ({
    text: transcript,
    language,
    model: 'ggml-small.bin',
    ms: 10,
  }));
  const settings = { language: 'es' as Language, today: '2026-11-25' };
  const agent = createAgentService({
    speechToText: { transcribe },
    languageModel: { ask: llm.askLLM },
    today: () => settings.today,
    language: () => settings.language,
  });
  return { agent, transcribe, settings, ...llm };
}

describe('createAgentService', () => {
  it('turns an expense into a draft dated today, with no category', async () => {
    const { agent, transcribe } = setup(expenseLLM({ name: 'Almuerzo', amount: '4.500' }));

    await expect(agent.interpret(audio)).resolves.toEqual({
      transcript: 'gasté 4.500 en almuerzo',
      reply: STAGED_REPLY.es,
      draft: { name: 'Almuerzo', amount: 4500, type: 'expense', category: '', date: '2026-11-25' },
    });
    expect(transcribe).toHaveBeenCalledWith(audio, 'es');
  });

  it('asks the router, then the expense agent, each with only its prompt and the transcript', async () => {
    const { agent, requests } = setup(expenseLLM());

    await agent.interpret(audio);

    const user = { role: 'user', content: 'gasté 4.500 en almuerzo' };
    expect(requests).toHaveLength(2);
    expect(requestAt(requests, 0)).toEqual({ messages: [{ role: 'system', content: ROUTER_PROMPT }, user], grammar: ROUTER_GRAMMAR });
    expect(requestAt(requests, 1)).toEqual({
      messages: [{ role: 'system', content: EXPENSE_PROMPT }, user],
      grammar: expenseGrammar([{ value: 4500, text: '4.500' }]),
    });
  });

  it('answers a message that is not an expense with a fixed reply, without asking the expense agent', async () => {
    const { agent, requests } = setup(otherLLM(), 'hola');

    await expect(agent.interpret(audio)).resolves.toEqual({ transcript: 'hola', reply: OTHER_REPLY.es });
    expect(requests).toHaveLength(1);
  });

  it('counts a router answer with no category as an expense', async () => {
    const askLLM = jest.fn(async () => ({ text: '' })) as any;
    const { agent } = setup({ askLLM, requests: [] });

    await expect(agent.interpret(audio)).resolves.toMatchObject({ draft: { name: '', amount: 0 } });
    expect(askLLM).toHaveBeenCalledTimes(2);
  });

  it('offers a number split over two lines as one line', async () => {
    const { agent, requests } = setup(expenseLLM(), 'gasté tres\nmil');

    await agent.interpret(audio);

    expect(requestAt(requests, 1).grammar).toBe(expenseGrammar([{ value: 3000, text: 'tres mil' }]));
  });

  it('reads the language and the date on every call', async () => {
    const { agent, transcribe, settings } = setup(expenseLLM({ name: 'Almuerzo', amount: '4.500' }));

    await agent.interpret(audio);
    settings.language = 'en';
    settings.today = '2026-11-26';
    const second = await agent.interpret(audio);

    expect(transcribe).toHaveBeenLastCalledWith(audio, 'en');
    expect(second.reply).toBe(STAGED_REPLY.en);
    expect(second.draft?.date).toBe('2026-11-26');
  });

  it('reports the transcript before the model runs', async () => {
    const events: string[] = [];
    const { askLLM } = otherLLM();
    const ask: LanguageModel['ask'] = async (messages, grammar) => {
      events.push('model');
      return askLLM(messages, grammar);
    };
    const { agent } = setup({ askLLM: ask as any, requests: [] }, 'hola');

    await agent.interpret(audio, { onTranscript: (text) => events.push(`transcript:${text}`) });

    expect(events).toEqual(['transcript:hola', 'model']);
  });

  it('propagates a transcription error without calling the model', async () => {
    const { agent, transcribe, askLLM } = setup(otherLLM());
    transcribe.mockRejectedValueOnce(new Error('boom'));

    await expect(agent.interpret(audio)).rejects.toThrow('boom');
    expect(askLLM).not.toHaveBeenCalled();
  });

  it('propagates a model error', async () => {
    const { agent, askLLM } = setup(otherLLM());
    askLLM.mockRejectedValueOnce(new Error('Agent is being used.'));

    await expect(agent.interpret(audio)).rejects.toThrow('Agent is being used.');
  });

  it('the llama and whisper adapters fit the service interfaces', () => {
    // Compile-time check: utils/ can't import the interfaces, so the fit is checked here.
    const languageModel: LanguageModel = createLlamaLanguageModel({} as any);
    const speechToText: SpeechToText = createWhisperSpeechToText({} as any);
    expect(typeof languageModel.ask).toBe('function');
    expect(typeof speechToText.transcribe).toBe('function');
  });
});

describe('fillDraft', () => {
  it('asks only the expense agent and returns its draft', async () => {
    const { askLLM, requests } = expenseLLM({ name: 'Pan', amount: 'tres mil' });

    const draft = await fillDraft({ ask: askLLM }, { message: 'pan por tres mil', language: 'es', date: '2026-11-25' });

    expect(draft).toMatchObject({ name: 'Pan', amount: 3000, date: '2026-11-25' });
    expect(requests).toHaveLength(1);
    expect(requestAt(requests, 0).messages[0]?.content).toBe(EXPENSE_PROMPT);
  });
});
