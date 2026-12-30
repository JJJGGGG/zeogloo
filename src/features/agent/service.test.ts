import type { Language } from '@/domain/language';
import { addNewExpenseTurn, requestAt, scriptedLLM, type ScriptedTurn } from '@/test/fake-llm';
import { createLlamaLanguageModel } from '@/utils/llama/llama-language-model';
import { createWhisperSpeechToText, type Transcription } from '@/utils/whisper/whisper-speech-to-text';
import {
  AMOUNT_DROPPED_REPLY,
  type AgentDefinition,
  buildMovementsAgentTools,
  buildMovementsSystemPrompt,
  createMovementsToolFunctions,
  STAGED_REPLY,
  ToolError,
  type ToolDefinition,
} from './model';
import { createAgentService, type LanguageModel, runAgent, type SpeechToText } from './service';

const tools = [
  {
    type: 'function',
    function: {
      name: 'echo',
      description: 'Echoes its input.',
      parameters: { type: 'object', properties: { value: { type: 'string' } } },
    },
  },
] as const satisfies readonly ToolDefinition[];

function makeDef(overrides: Partial<AgentDefinition<typeof tools>> = {}) {
  const echo = jest.fn(async (params: { value?: string }) => `eco:${params.value ?? ''}`);
  const def: AgentDefinition<typeof tools> = {
    systemPrompt: 'SYSTEM',
    tools,
    toolFunctions: { echo },
    ...overrides,
  };
  return { def, echo };
}

describe('runAgent', () => {
  it('returns the text when the model answers without tools', async () => {
    const { def } = makeDef();
    const { askLLM, requests } = scriptedLLM([{ text: 'Hola' }]);

    const result = await runAgent(def, 'hola', { askLLM });

    expect(result.text).toBe('Hola');
    expect(requests).toHaveLength(1);
    expect(requestAt(requests, 0).messages).toEqual([
      { role: 'system', content: 'SYSTEM' },
      { role: 'user', content: 'hola' },
    ]);
    expect(requestAt(requests, 0).toolNames).toEqual(['echo']);
  });

  describe('end_in_tool_use', () => {
    const endingTools = [{ ...tools[0], end_in_tool_use: true }] as const satisfies readonly ToolDefinition[];

    it('ends the run when the tool succeeds, with its output as the reply', async () => {
      const echo = jest.fn(async () => 'Revisa el gasto y confírmalo.');
      const def: AgentDefinition<typeof endingTools> = { systemPrompt: 'SYSTEM', tools: endingTools, toolFunctions: { echo } };
      const { askLLM, requests } = scriptedLLM([{ toolCalls: [{ id: 'c', name: 'echo', arguments: '{}' }] }]);

      const result = await runAgent(def, 'x', { askLLM });

      expect(result.text).toBe('Revisa el gasto y confírmalo.');
      expect(requests).toHaveLength(1);
      expect(result.messages.at(-1)).toEqual({ role: 'tool', tool_call_id: 'c', content: 'Revisa el gasto y confírmalo.' });
    });

    it('keeps looping when the tool fails, so the model sees the error', async () => {
      const echo = jest.fn(async () => {
        throw new ToolError('{"status":"error","errors":{"value":"missing"}}');
      });
      const def: AgentDefinition<typeof endingTools> = { systemPrompt: 'SYSTEM', tools: endingTools, toolFunctions: { echo } };
      const { askLLM, requests } = scriptedLLM([{ toolCalls: [{ id: 'c', name: 'echo', arguments: '{}' }] }, { text: 'Falta el valor.' }]);

      const result = await runAgent(def, 'x', { askLLM });

      expect(result.text).toBe('Falta el valor.');
      expect(requestAt(requests, 1).messages.at(-1)!.content).toBe('{"status":"error","errors":{"value":"missing"}}');
    });

    it('never sends end_in_tool_use to the model', async () => {
      const def: AgentDefinition<typeof endingTools> = {
        systemPrompt: 'SYSTEM',
        tools: endingTools,
        toolFunctions: { echo: jest.fn(async () => 'ok') },
      };
      const askLLM = jest.fn(async (_messages: unknown, _tools: readonly ToolDefinition[]) => ({ text: 'hola' }) as any);

      await runAgent(def, 'x', { askLLM });

      expect(askLLM.mock.calls[0]?.[1][0]).not.toHaveProperty('end_in_tool_use');
    });
  });

  it('runs a tool call and sends the result back with the matching id', async () => {
    const { def, echo } = makeDef();
    const { askLLM, requests } = scriptedLLM([
      { toolCalls: [{ id: 'c1', name: 'echo', arguments: '{"value":"a"}' }] },
      { text: 'listo' },
    ]);

    const result = await runAgent(def, 'x', { askLLM });

    expect(echo).toHaveBeenCalledWith({ value: 'a' });
    expect(result.text).toBe('listo');
    expect(requestAt(requests, 1).messages.at(-1)).toEqual({ role: 'tool', tool_call_id: 'c1', content: 'eco:a' });
  });

  it('accepts arguments already parsed as an object, and empty arguments', async () => {
    const { def, echo } = makeDef();
    const { askLLM } = scriptedLLM([
      { toolCalls: [{ id: 'a', name: 'echo', arguments: { value: 'obj' } }, { id: 'b', name: 'echo', arguments: '' }] },
      { text: 'ok' },
    ]);

    await runAgent(def, 'x', { askLLM });

    expect(echo).toHaveBeenNthCalledWith(1, { value: 'obj' });
    expect(echo).toHaveBeenNthCalledWith(2, {});
  });

  it('generates an id for calls without one', async () => {
    const { def } = makeDef();
    const { askLLM, requests } = scriptedLLM([{ toolCalls: [{ name: 'echo', arguments: '{}' }] }, { text: 'ok' }]);

    await runAgent(def, 'x', { askLLM });

    const [assistant, tool] = requestAt(requests, 1).messages.slice(-2);
    const id = assistant?.tool_calls?.[0]?.id;
    expect(id).toMatch(/^call_echo_/);
    expect(tool?.tool_call_id).toBe(id);
  });

  it.each([
    ['invalid JSON', 'echo', '{value:', /no son JSON válido/],
    ['a JSON array', 'echo', '[1,2]', /deben ser un objeto JSON/],
    ['an unexpected type', 'echo', 42, /tipo inesperado/],
    ['an unknown tool', 'borrarTodo', '{}', /not registered/],
  ])('reports %s back to the model instead of throwing', async (_label, name, args, pattern) => {
    const { def, echo } = makeDef();
    const { askLLM, requests } = scriptedLLM([{ toolCalls: [{ id: 'c', name, arguments: args }] }, { text: 'ok' }]);

    const result = await runAgent(def, 'x', { askLLM });

    expect(result.text).toBe('ok');
    expect(echo).not.toHaveBeenCalled();
    const toolMsg = requestAt(requests, 1).messages.at(-1)!;
    expect(toolMsg.role).toBe('tool');
    expect(toolMsg.content).toMatch(/^Error al ejecutar la herramienta/);
    expect(toolMsg.content).toMatch(pattern);
  });

  it('reports a throwing tool function back to the model', async () => {
    const echo = jest.fn(async () => {
      throw new Error('db caída');
    });
    const { def } = makeDef({ toolFunctions: { echo } });
    const { askLLM, requests } = scriptedLLM([{ toolCalls: [{ id: 'c', name: 'echo', arguments: '{}' }] }, { text: 'ok' }]);

    await runAgent(def, 'x', { askLLM });

    expect(requestAt(requests, 1).messages.at(-1)!.content).toMatch(/db caída/);
  });

  it('answers every call in a multi-call turn', async () => {
    const { def } = makeDef();
    const { askLLM, requests } = scriptedLLM([
      { toolCalls: [{ id: '1', name: 'echo', arguments: '{"value":"a"}' }, { id: '2', name: 'nope', arguments: '{}' }] },
      { text: 'ok' },
    ]);

    await runAgent(def, 'x', { askLLM });

    const toolMsgs = requestAt(requests, 1).messages.filter((m) => m.role === 'tool');
    expect(toolMsgs.map((m) => m.tool_call_id)).toEqual(['1', '2']);
  });

  it('throws after maxTurns without a final answer', async () => {
    const { def } = makeDef({ maxTurns: 3 });
    const { askLLM } = scriptedLLM([{ toolCalls: [{ id: 'c', name: 'echo', arguments: '{}' }] }]);

    await expect(runAgent(def, 'x', { askLLM })).rejects.toThrow(/límite de pasos/);
    expect(askLLM).toHaveBeenCalledTimes(3);
  });

  it('defaults to 5 turns', async () => {
    const { def } = makeDef();
    const { askLLM } = scriptedLLM([{ toolCalls: [{ id: 'c', name: 'echo', arguments: '{}' }] }]);

    await expect(runAgent(def, 'x', { askLLM })).rejects.toThrow();
    expect(askLLM).toHaveBeenCalledTimes(5);
  });
});

describe('agent writes need confirmation', () => {
  const TOOLS = buildMovementsAgentTools('es');
  const makeDeps = () => ({ stageDraft: jest.fn(), getToday: jest.fn(() => '2026-11-25'), language: 'es' as const, message: 'gasté 4500 en almuerzo' });

  it('a full agent run that calls addNewExpense only stages a draft and ends with the fixed reply', async () => {
    const deps = makeDeps();
    const { askLLM, requests } = scriptedLLM([addNewExpenseTurn({ name: 'Almuerzo', amount: '4500' })]);

    const result = await runAgent(
      { systemPrompt: buildMovementsSystemPrompt('es'), tools: TOOLS, toolFunctions: createMovementsToolFunctions(deps) },
      'gasté 4500 en almuerzo',
      { askLLM },
    );

    expect(deps.stageDraft).toHaveBeenCalledTimes(1);
    expect(result.text).toBe(STAGED_REPLY.es);
    expect(requests).toHaveLength(1);
  });

  it('a missing amount still stages the draft, with the amount empty', async () => {
    const deps = { ...makeDeps(), message: 'anota la bencina' };
    const { askLLM, requests } = scriptedLLM([addNewExpenseTurn({ name: 'Bencina' })]);

    const result = await runAgent(
      { systemPrompt: buildMovementsSystemPrompt('es'), tools: TOOLS, toolFunctions: createMovementsToolFunctions(deps) },
      'anota la bencina',
      { askLLM },
    );

    expect(deps.stageDraft).toHaveBeenCalledWith(expect.objectContaining({ name: 'Bencina', amount: 0 }));
    expect(result.text).toBe(STAGED_REPLY.es);
    expect(requests).toHaveLength(1);
  });

  it('a name that is too short goes back to the model, which fixes it', async () => {
    const deps = { ...makeDeps(), message: 'cargué bencina, veinte mil' };
    const { askLLM, requests } = scriptedLLM([addNewExpenseTurn({ name: 'B', amount: '20000' }), addNewExpenseTurn({ name: 'Bencina', amount: '20000' })]);

    const result = await runAgent(
      { systemPrompt: buildMovementsSystemPrompt('es'), tools: TOOLS, toolFunctions: createMovementsToolFunctions(deps) },
      'cargué bencina, veinte mil',
      { askLLM },
    );

    expect(JSON.parse(requestAt(requests, 1).messages.at(-1)!.content).status).toBe('error');
    expect(deps.stageDraft).toHaveBeenCalledTimes(1);
    expect(result.text).toBe(STAGED_REPLY.es);
  });
});

describe('retry for a wrong amount', () => {
  const message = 'Pagué la cuenta, quince mil';
  const wrong = { toolCalls: [{ id: 'w', name: 'addNewExpense', arguments: '{"name":"Cuenta","amount":"quinientos"}' }] };
  const thought = { text: '<think>pagó quinientos</think>', ...wrong };

  async function run(turns: ScriptedTurn[], maxTurns?: number) {
    const stageDraft = jest.fn();
    const llm = scriptedLLM(turns);
    const toolFunctions = createMovementsToolFunctions({ stageDraft, getToday: () => '2026-11-25', language: 'es', message });
    const def = { systemPrompt: 'S', tools: buildMovementsAgentTools('es'), toolFunctions, maxTurns };
    const result = await runAgent(def, message, { askLLM: llm.askLLM });
    return { stageDraft, result, ...llm };
  }

  const draft = (amount: number) => expect.objectContaining({ name: 'Cuenta', amount });

  it('sends the retry without the reasoning or the wrong amount', async () => {
    const { requests, stageDraft, result } = await run([thought, addNewExpenseTurn({ name: 'Cuenta', amount: 'quince mil' })]);

    const sent = requestAt(requests, 1).messages;
    expect(JSON.stringify(sent)).not.toMatch(/quinientos/);
    expect(sent.at(-2)).toMatchObject({ role: 'assistant', content: '' });
    expect(stageDraft).toHaveBeenCalledWith(draft(15000));
    expect(result.text).toBe(STAGED_REPLY.es);
  });

  it('turns thinking on only for the call that fixes a rejected one', async () => {
    const { askLLM } = await run([wrong, addNewExpenseTurn({ name: 'Cuenta', amount: 'quince mil' })]);

    expect(askLLM.mock.calls.map((call) => call[3])).toEqual([{ thinking: false }, { thinking: true }]);
  });

  it('thinks after a rejected name, and stops once a call is accepted', async () => {
    const unnamed = { toolCalls: [{ id: 'n', name: 'addNewExpense', arguments: '{"name":"C","amount":"quince mil"}' }] };

    const { askLLM } = await run([unnamed, { toolCalls: [{ id: 'x', name: 'nope', arguments: '{}' }] }, { text: 'No sé.' }]);

    expect(askLLM.mock.calls.map((call) => call[3])).toEqual([{ thinking: false }, { thinking: true }, { thinking: true }]);
  });

  it('asks only once: a second wrong amount stages the card without it', async () => {
    const { requests, stageDraft, result } = await run([wrong, wrong]);

    expect(requests).toHaveLength(2);
    expect(stageDraft).toHaveBeenCalledWith(draft(0));
    expect(result.text).toBe(AMOUNT_DROPPED_REPLY.es);
  });

  it('still stages the card when the model answers the retry without a call', async () => {
    const { stageDraft, result } = await run([wrong, { text: 'No sé.' }]);

    expect(stageDraft).toHaveBeenCalledWith(draft(0));
    expect(result.text).toBe(AMOUNT_DROPPED_REPLY.es);
  });

  it('still stages the card when the steps run out before the retry', async () => {
    const { stageDraft, result } = await run([wrong], 1);

    expect(stageDraft).toHaveBeenCalledWith(draft(0));
    expect(result.text).toBe(AMOUNT_DROPPED_REPLY.es);
  });

  it('still stages the card when a skipped call of that turn has broken arguments', async () => {
    const broken = { toolCalls: [...wrong.toolCalls, { id: 'r', name: 'addNewExpense', arguments: '{"name":"Cuenta","amo' }] };

    const { stageDraft, result } = await run([broken, { text: 'No sé.' }]);

    expect(stageDraft).toHaveBeenCalledWith(draft(0));
    expect(result.text).toBe(AMOUNT_DROPPED_REPLY.es);
  });

  it('leaves the other calls of that turn for the retry', async () => {
    const two = { toolCalls: [...wrong.toolCalls, { id: 'r', name: 'addNewExpense', arguments: '{"name":"Cuenta","amount":"quince mil"}' }] };

    const { requests, stageDraft } = await run([two, addNewExpenseTurn({ name: 'Cuenta', amount: 'quince mil' })]);

    expect(requests).toHaveLength(2);
    expect(stageDraft).toHaveBeenCalledTimes(1);
    expect(requestAt(requests, 1).messages.filter((m) => m.role === 'tool')).toHaveLength(1);
  });

  it('still stages the card when the model fails on the retry', async () => {
    const stageDraft = jest.fn();
    const toolFunctions = createMovementsToolFunctions({ stageDraft, getToday: () => '2026-11-25', language: 'es', message });
    const { askLLM } = scriptedLLM([wrong]);
    const failsOnRetry = jest.fn(askLLM).mockImplementationOnce(askLLM).mockRejectedValue(new Error('context full'));

    const result = await runAgent({ systemPrompt: 'S', tools: buildMovementsAgentTools('es'), toolFunctions }, message, { askLLM: failsOnRetry });

    expect(stageDraft).toHaveBeenCalledWith(draft(0));
    expect(result.text).toBe(AMOUNT_DROPPED_REPLY.es);
  });
});

describe('createAgentService', () => {
  const audio = new ArrayBuffer(8);

  function setup(turns: ScriptedTurn[], transcript = 'gasté 4.500 en almuerzo') {
    const llm = scriptedLLM(turns);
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

  it('interpret turns a clear expense into a draft dated today, with no category', async () => {
    const { agent, transcribe } = setup([addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' })]);

    await expect(agent.interpret(audio)).resolves.toEqual({
      transcript: 'gasté 4.500 en almuerzo',
      reply: STAGED_REPLY.es,
      draft: { name: 'Almuerzo', amount: 4500, type: 'expense', category: '', date: '2026-11-25' },
    });
    expect(transcribe).toHaveBeenCalledWith(audio, 'es');
  });

  it('interpret keeps the first draft when the model calls addNewExpense twice in one turn', async () => {
    const { agent } = setup([
      {
        toolCalls: [
          { name: 'addNewExpense', arguments: { name: 'Pan', amount: '5000' } },
          { name: 'addNewExpense', arguments: { name: 'Entrada museo', amount: '4200' } },
        ],
      },
    ], 'pan por 5000 y entrada al museo por 4200');

    const { draft } = await agent.interpret(audio);

    expect(draft).toEqual({ name: 'Pan', amount: 5000, type: 'expense', category: '', date: '2026-11-25' });
  });

  it('interpret returns a draft with the amount empty when the amount is missing', async () => {
    const { agent } = setup([addNewExpenseTurn({ name: 'Bencina' })], 'anota la bencina');

    await expect(agent.interpret(audio)).resolves.toEqual({
      transcript: 'anota la bencina',
      reply: STAGED_REPLY.es,
      draft: { name: 'Bencina', amount: 0, type: 'expense', category: '', date: '2026-11-25' },
    });
  });

  it('interpret sends the model only the system prompt and the transcript', async () => {
    const { agent, requests } = setup([{ text: 'Hola' }], 'hola');

    await agent.interpret(audio);

    expect(requestAt(requests, 0).messages).toEqual([
      { role: 'system', content: buildMovementsSystemPrompt('es') },
      { role: 'user', content: 'hola' },
    ]);
    expect(requestAt(requests, 0).toolNames).toEqual(['addNewExpense']);
  });

  it('interpret reads the language and the date on every call', async () => {
    const { agent, transcribe, requests, settings } = setup([
      addNewExpenseTurn({ name: 'Almuerzo', amount: '4500' }),
      addNewExpenseTurn({ name: 'Lunch', amount: '4500' }),
    ]);

    await agent.interpret(audio);
    settings.language = 'en';
    settings.today = '2026-11-26';
    const second = await agent.interpret(audio);

    expect(transcribe).toHaveBeenLastCalledWith(audio, 'en');
    expect(requestAt(requests, 1).messages[0]?.content).toBe(buildMovementsSystemPrompt('en'));
    expect(second.reply).toBe(STAGED_REPLY.en);
    expect(second.draft?.date).toBe('2026-11-26');
  });

  it('interpret reports the transcript before the model runs, and streams tokens', async () => {
    const events: string[] = [];
    const ask: LanguageModel['ask'] = async (_m, _t, onToken) => {
      events.push('model');
      onToken?.({ content: 'Ho' });
      return { text: 'Hola' };
    };
    const speechToText: SpeechToText = { transcribe: async (_a, language) => ({ text: 'hola', language, model: 'm', ms: 1 }) };
    const agent = createAgentService({
      speechToText,
      languageModel: { ask },
      today: () => '2026-11-25',
      language: () => 'es',
    });

    await agent.interpret(audio, {
      onTranscript: (text) => events.push(`transcript:${text}`),
      onToken: (token) => events.push(`token:${token.content}`),
    });

    expect(events).toEqual(['transcript:hola', 'model', 'token:Ho']);
  });

  it('interpret propagates a transcription error without calling the model', async () => {
    const { agent, transcribe, askLLM } = setup([{ text: 'x' }]);
    transcribe.mockRejectedValueOnce(new Error('boom'));

    await expect(agent.interpret(audio)).rejects.toThrow('boom');
    expect(askLLM).not.toHaveBeenCalled();
  });

  it('interpret propagates a model error', async () => {
    const { agent, askLLM } = setup([{ text: 'x' }]);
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
