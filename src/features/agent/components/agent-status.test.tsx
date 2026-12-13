import { SettingsProviders } from '@/test/providers';
import { render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { AccessibilityInfo } from 'react-native';
import { AgentStatus } from './agent-status';

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});

beforeEach(async () => {
  announce.mockClear();
  await (Storage as any).clear();
});

const renderStatus = (phase: Parameters<typeof AgentStatus>[0]['phase'], locked = false) =>
  render(<AgentStatus phase={phase} locked={locked} />, { wrapper: SettingsProviders });

describe('AgentStatus', () => {
  it('shows the idle hint without announcing it', async () => {
    await renderStatus('idle');

    expect(screen.getByText('Mantén para hablar')).toBeTruthy();
    expect(announce).not.toHaveBeenCalled();
  });

  it('announces why the mic is locked', async () => {
    await renderStatus('idle', true);

    expect(screen.getByText('Guarda o descarta el gasto primero')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Guarda o descarta el gasto primero');
  });

  it('announces what the agent is doing', async () => {
    await renderStatus('processing');

    expect(screen.getByText('Interpretando…')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Interpretando…');
  });
});
