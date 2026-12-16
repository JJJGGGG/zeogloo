import { SettingsProviders } from '@/test/providers';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AddMovementButton } from './add-movement-button';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <SettingsProviders>{children}</SettingsProviders>
    </SafeAreaProvider>
  );
}

beforeEach(async () => {
  await (Storage as any).clear();
});

describe('AddMovementButton', () => {
  it.each([
    ['es', 'Agregar', 'Agregar movimiento'],
    ['en', 'Add', 'Add transaction'],
  ])('in %s shows %p and is read out as %p', async (language, visible, spoken) => {
    await Storage.setItem('language', language);
    await render(<AddMovementButton onPress={jest.fn()} />, { wrapper: Wrapper });

    expect(screen.getByText(visible)).toBeTruthy();
    expect(screen.getByRole('button', { name: spoken })).toBeTruthy();
  });

  it('calls onPress', async () => {
    const onPress = jest.fn();
    await render(<AddMovementButton onPress={onPress} />, { wrapper: Wrapper });

    await fireEvent.press(screen.getByLabelText('Agregar movimiento'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
