import { SettingsProviders } from '@/test/providers';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AgentLauncher } from './agent-launcher';

describe('AgentLauncher', () => {
  it('is named as the assistant, and a tap opens it', async () => {
    const onPress = jest.fn();
    await render(<AgentLauncher onPress={onPress} />, { wrapper: SettingsProviders });

    expect(screen.getByText('Asistente')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Asistente: registrar un gasto por voz'));

    expect(onPress).toHaveBeenCalled();
  });
});
