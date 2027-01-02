import { SettingsProviders } from '@/test/providers';
import { render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SetupGate } from './setup-gate';

const ready = { isReady: true, failed: false, downloadProgress: 100, isPreparing: false };
const failedModel = { isReady: false, failed: true, downloadProgress: 40, isPreparing: false };
const loadingModel = { isReady: false, failed: false, downloadProgress: 100, isPreparing: false };
const migrated = { success: true, failed: false };

type Status = Omit<Parameters<typeof SetupGate>[0], 'children'>;

async function renderGate(status: Partial<Status>) {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 0, height: 0 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <SetupGate migrations={migrated} speech={ready} language={ready} {...status}>
        <Text>app</Text>
      </SetupGate>
    </SafeAreaProvider>,
    { wrapper: SettingsProviders },
  );
}

beforeEach(async () => {
  await (Storage as any).clear();
});

describe('SetupGate', () => {
  it('shows the app once everything is ready', async () => {
    await renderGate({});
    expect(screen.getByText('app')).toBeTruthy();
  });

  it.each([
    ['es', 'downloading', { ...loadingModel, downloadProgress: 40 }, '40%'],
    ['es', 'loading', loadingModel, 'Cargando'],
    ['es', 'preparing', { ...loadingModel, isPreparing: true }, 'Preparando'],
    ['en', 'loading', loadingModel, 'Loading'],
    ['en', 'preparing', { ...loadingModel, isPreparing: true }, 'Preparing'],
  ] as const)('in %s, says a model is %s', async (language, _phase, status, text) => {
    await Storage.setItem('language', language);
    await renderGate({ language: status });

    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText('app')).toBeNull();
  });

  it.each([
    ['es', 'speech', 'No se pudo preparar el asistente. Cierra y vuelve a abrir la app.'],
    ['es', 'language', 'No se pudo preparar el asistente. Cierra y vuelve a abrir la app.'],
    ['en', 'speech', "Couldn't set up the assistant. Close and reopen the app."],
    ['en', 'language', "Couldn't set up the assistant. Close and reopen the app."],
  ] as const)('in %s, a failed %s model shows one translated message', async (language, model, message) => {
    await Storage.setItem('language', language);
    await renderGate({ [model]: failedModel });

    expect(screen.getAllByText(message)).toHaveLength(1);
    expect(screen.queryByText('app')).toBeNull();
  });

  it('shows the message once when both models fail', async () => {
    await renderGate({ speech: failedModel, language: failedModel });
    expect(screen.getAllByText('No se pudo preparar el asistente. Cierra y vuelve a abrir la app.')).toHaveLength(1);
  });

  it.each([
    ['es', 'No se pudo preparar la base de datos. Cierra y vuelve a abrir la app.', /^No se pudo preparar el asistente/],
    ['en', "Couldn't prepare the database. Close and reopen the app.", /^Couldn't set up the assistant/],
  ])('in %s, a failed database shows its own translated message', async (language, message, modelMessage) => {
    await Storage.setItem('language', language);
    await renderGate({ migrations: { success: false, failed: true }, speech: failedModel });

    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByText(modelMessage)).toBeNull();
  });
});
