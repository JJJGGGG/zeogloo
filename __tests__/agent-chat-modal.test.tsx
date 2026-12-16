// The voice agent screen from audio to saved movement, through its route entry.
// Lives outside src/app/ because expo-router would load a test file there as a route.
// Native pieces are faked: the microphone hands over a buffer, Whisper returns a fixed text,
// and the model is scripted. Saving goes through the real movement service and an in-memory db.
// Whisper and the model are fake engines given to the agent provider; only the microphone
// (a native recorder hook) and the dev flag are module mocks.
import VoiceAgentApp from '@/app/(app)/agent-chat-modal';
import { createServices, type Services } from '@/container';
import { createTestDb } from '@/test/testDb';
import { addNewExpenseTurn, scriptedLLM } from '@/test/fake-llm';
import { agentWrapper } from '@/test/agent-providers';
import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockTranscribe = jest.fn();
const mockStart = jest.fn(async () => {});

// Releasing the button hands a recorded buffer to the screen's callback, as the real hook does.
jest.mock('@/utils/audio/use-microphone-recording', () => ({
  useMicrophoneRecording: (callback: (audio: ArrayBuffer) => Promise<void>) => [
    mockStart,
    async () => callback(new ArrayBuffer(8)),
    false,
  ],
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const TRANSCRIPT = 'Gasté 4.500 en un almuerzo';

let services: Services;
let queryClient: QueryClient;

// Only Date is faked, so "today" is 2026-11-25 wherever the code reads the clock; timers stay real.
const REAL_TIMERS = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate',
  'nextTick', 'queueMicrotask', 'hrtime', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback'] as const;

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 10, 25, 12), doNotFake: [...REAL_TIMERS] });
  mockTranscribe.mockReset().mockResolvedValue({ text: TRANSCRIPT, language: 'es', model: 'ggml-small.bin', ms: 1 });
  mockStart.mockReset().mockResolvedValue(undefined);
  services = createServices(await createTestDb());
  queryClient = new QueryClient();
});

// Cached queries hold gc timers that keep a single-file Jest run from exiting.
afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// The screen logs the error it shows; this keeps the expected log out of the output and checks it.
const expectLoggedError = () => jest.spyOn(console, 'error').mockImplementation(() => {});

type AskLLM = ReturnType<typeof scriptedLLM>['askLLM'];

// `closeScreen` and `reopenScreen` unmount and mount the screen under the same providers, as the modal does.
async function renderScreen(askLLM: AskLLM) {
  const view = await render(<VoiceAgentApp />, {
    wrapper: agentWrapper({ askLLM, speechToText: { transcribe: mockTranscribe }, queryClient, services }),
  });
  return { closeScreen: () => view.rerender(<></>), reopenScreen: () => view.rerender(<VoiceAgentApp />) };
}

async function speak() {
  const button = screen.getByLabelText('Mantén presionado para dictar un gasto');
  await fireEvent(button, 'pressIn');
  await fireEvent(button, 'pressOut');
}

describe('voice agent screen', () => {
  it('turns speech into a draft, and saves it only when the user confirms', async () => {
    await renderScreen(scriptedLLM([addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' })]).askLLM);
    expect(screen.getByText('¿Qué gasto quieres registrar?')).toBeTruthy();
    expect(screen.getByText('Mantén para hablar')).toBeTruthy();

    await speak();

    expect(mockTranscribe).toHaveBeenCalledWith(expect.any(ArrayBuffer), 'es');
    expect(await screen.findByLabelText(`Tú: ${TRANSCRIPT}`)).toBeTruthy();
    expect(screen.getByLabelText('Asistente: Revisa el gasto y confírmalo.')).toBeTruthy();
    expect(screen.getByText('Revisa antes de guardar')).toBeTruthy();
    // The microphone stays locked while the draft is open, and nothing is saved yet.
    expect(screen.getByLabelText('Guarda o descarta el gasto primero').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('Guarda o descarta el gasto primero')).toBeTruthy();
    expect(screen.queryByText('Mantén para hablar')).toBeNull();
    expect(await services.movements.list()).toEqual([]);

    await fireEvent.press(screen.getByLabelText('Comida'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(await screen.findByText('Guardado: Almuerzo')).toBeTruthy();
    expect(screen.getByText('Mantén para hablar')).toBeTruthy();
    expect(await services.movements.list()).toEqual([
      expect.objectContaining({ name: 'Almuerzo', amount: 4500, type: 'expense', category: 'Comida', date: '2026-11-25' }),
    ]);
    expect(screen.getByLabelText('Mantén presionado para dictar un gasto').props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('keeps each resolved card under the message that created it', async () => {
    const turn = addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' });
    await renderScreen(scriptedLLM([turn, turn, turn]).askLLM);

    await speak();
    await fireEvent.press(await screen.findByLabelText('Descartar'));
    await speak();
    await fireEvent.press(await screen.findByLabelText('Comida'));
    await fireEvent.press(screen.getByLabelText('Guardar'));
    await screen.findByText('Guardado: Almuerzo');
    await speak();
    await fireEvent.press(await screen.findByLabelText('Descartar'));

    // What was said and what became of each card, in the order on screen. Bubble text ends in a hair space.
    const shown = screen.getAllByText(/^(Gasté 4\.500 en un almuerzo|Descartado|Guardado: Almuerzo)$/);
    expect(shown.map((node) => String(node.props.children).trim())).toEqual([
      TRANSCRIPT, 'Descartado',
      TRANSCRIPT, 'Guardado: Almuerzo',
      TRANSCRIPT, 'Descartado',
    ]);
  });

  it('keeps the history when the screen is closed and reopened', async () => {
    const { closeScreen, reopenScreen } = await renderScreen(
      scriptedLLM([addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' })]).askLLM,
    );
    await speak();
    await fireEvent.press(await screen.findByLabelText('Descartar'));

    await closeScreen();
    expect(screen.queryByText('Descartado')).toBeNull();
    await reopenScreen();

    expect(screen.getByLabelText(`Tú: ${TRANSCRIPT}`)).toBeTruthy();
    expect(screen.getByText('Descartado')).toBeTruthy();
    expect(screen.queryByText('¿Qué gasto quieres registrar?')).toBeNull();
  });

  it('keeps the edits of an open card when the screen is closed and reopened', async () => {
    const { closeScreen, reopenScreen } = await renderScreen(
      scriptedLLM([addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' })]).askLLM,
    );
    await speak();
    await fireEvent.press(await screen.findByLabelText('Gasto de $4.500'));
    await fireEvent.changeText(screen.getByDisplayValue('4.500'), '8000');
    await fireEvent.press(screen.getByLabelText('Comida'));

    await closeScreen();
    await reopenScreen();
    expect(screen.getByDisplayValue('8.000')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(await screen.findByText('Guardado: Almuerzo')).toBeTruthy();
    expect(await services.movements.list()).toEqual([expect.objectContaining({ amount: 8000, category: 'Comida' })]);
  });

  it('still says why a save was refused after the screen is reopened', async () => {
    const { closeScreen, reopenScreen } = await renderScreen(
      scriptedLLM([addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' })]).askLLM,
    );
    await speak();
    await fireEvent.press(await screen.findByLabelText('Gasto de $4.500'));
    await fireEvent.changeText(screen.getByDisplayValue('4.500'), '');
    await fireEvent.press(screen.getByLabelText('Comida'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    await closeScreen();
    await reopenScreen();

    expect(screen.getByText('Ingresa un monto.')).toBeTruthy();
    expect(screen.getByText('Revisa los campos marcados.')).toBeTruthy();
  });

  it('finishes a message sent before the screen closed, and keeps the mic busy until then', async () => {
    let finish!: () => void;
    const answer = scriptedLLM([addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' })]).askLLM;
    const askLLM = jest.fn(async (...request: Parameters<AskLLM>) => {
      await new Promise<void>((resolve) => (finish = resolve));
      return answer(...request);
    }) as unknown as AskLLM;
    const { closeScreen, reopenScreen } = await renderScreen(askLLM);
    await speak();

    await closeScreen();
    await reopenScreen();

    expect(screen.getByText('Interpretando…')).toBeTruthy();
    expect(screen.queryByText('Mantén para hablar')).toBeNull();
    expect(screen.getByLabelText('Mantén presionado para dictar un gasto').props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => finish());
    expect(await screen.findByText('Revisa antes de guardar')).toBeTruthy();
  });

  it('keeps the error of a message that failed while the screen was closed, until retried', async () => {
    expectLoggedError();
    let fail!: () => void;
    const askLLM = jest.fn(
      () => new Promise((_resolve, reject) => (fail = () => reject(new Error('Agent is being used.')))),
    ) as unknown as AskLLM;
    const { closeScreen, reopenScreen } = await renderScreen(askLLM);
    await speak();

    await closeScreen();
    await act(async () => fail());
    await reopenScreen();

    expect(screen.getByText('No se pudo procesar lo que dijiste. Inténtalo de nuevo.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Reintentar'));
    expect(screen.queryByText('No se pudo procesar lo que dijiste. Inténtalo de nuevo.')).toBeNull();
  });

  it('says the history ends with the app, before and after the first message', async () => {
    await renderScreen(scriptedLLM([{ text: 'Hola' }]).askLLM);
    const notice = 'El historial se borra al cerrar la app';
    expect(screen.getByText(notice)).toBeTruthy();

    await speak();

    await screen.findByLabelText('Asistente: Hola');
    expect(screen.getByText(notice)).toBeTruthy();
  });

  it('keeps a draft that fails validation open, shows the field error and saves nothing', async () => {
    await renderScreen(scriptedLLM([addNewExpenseTurn({ name: 'Almuerzo', amount: '4.500' })]).askLLM);
    await speak();
    await screen.findByText('Revisa antes de guardar');

    await fireEvent.press(screen.getByLabelText('Gasto de $4.500'));
    await fireEvent.changeText(screen.getByDisplayValue('4.500'), '');
    await fireEvent.press(screen.getByLabelText('Comida'));
    await fireEvent.press(screen.getByLabelText('Guardar'));

    expect(await screen.findByText('Ingresa un monto.')).toBeTruthy();
    expect(screen.getByText('Revisa los campos marcados.')).toBeTruthy();
    expect(screen.getByText('Revisa antes de guardar')).toBeTruthy();
    expect(await services.movements.list()).toEqual([]);
  });

  it('shows the reply and no card when the model finds a value missing', async () => {
    mockTranscribe.mockResolvedValue({ text: 'Registra un gasto en comida', language: 'es', model: 'ggml-small.bin', ms: 1 });
    await renderScreen(scriptedLLM([addNewExpenseTurn({ name: 'Comida' }), { text: 'Falta el monto. Dime el gasto completo.' }]).askLLM);

    await speak();

    expect(await screen.findByLabelText('Asistente: Falta el monto. Dime el gasto completo.')).toBeTruthy();
    expect(screen.queryByText('Revisa antes de guardar')).toBeNull();
    expect(screen.getByLabelText('Mantén presionado para dictar un gasto').props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('shows a generic error with retry when the model fails', async () => {
    const logged = expectLoggedError();
    const askLLM = jest.fn().mockRejectedValue(new Error('Agent is being used.')) as unknown as AskLLM;
    await renderScreen(askLLM);

    await speak();

    expect(await screen.findByText('No se pudo procesar lo que dijiste. Inténtalo de nuevo.')).toBeTruthy();
    expect(logged).toHaveBeenCalledWith(new Error('Agent is being used.'));
    await fireEvent.press(screen.getByText('Reintentar'));
    await waitFor(() => expect(screen.queryByText('No se pudo procesar lo que dijiste. Inténtalo de nuevo.')).toBeNull());
  });

  it('shows the permission error when the microphone is not allowed', async () => {
    const logged = expectLoggedError();
    mockStart.mockRejectedValue(new Error('No permission was given to record audio.'));
    await renderScreen(scriptedLLM([{ text: 'x' }]).askLLM);

    await fireEvent(screen.getByLabelText('Mantén presionado para dictar un gasto'), 'pressIn');

    expect(await screen.findByText('No hay permiso para usar el micrófono. Actívalo en los ajustes del sistema.')).toBeTruthy();
    expect(mockTranscribe).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith(new Error('No permission was given to record audio.'));
  });
});
