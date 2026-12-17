// The way into each group of settings, through the route entries. Lives outside src/app/ because
// expo-router would load a test file there as a route.
import SettingsIndex from '@/app/(app)/(tabs)/(drawer)/ajustes';
import GeneralSettings from '@/app/(app)/(tabs)/(drawer)/ajustes/general';
import { SettingsProviders } from '@/test/providers';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: mockBack }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

beforeEach(async () => {
  mockPush.mockClear();
  mockBack.mockClear();
  await (Storage as any).clear();
});

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <SettingsProviders>{children}</SettingsProviders>
    </SafeAreaProvider>
  );
}

it.each([
  ['General: Idioma', '/ajustes/general'],
  ['Balance: Día de pago', '/ajustes/balance'],
])('opens the group from the %s row', async (row, route) => {
  await render(<SettingsIndex />, { wrapper: Wrapper });

  await fireEvent.press(screen.getByLabelText(row));

  expect(mockPush).toHaveBeenCalledWith(route);
});

it('changes the language under General and goes back to Settings', async () => {
  await render(<GeneralSettings />, { wrapper: Wrapper });

  await fireEvent.press(screen.getByLabelText('English'));
  await fireEvent.press(screen.getByLabelText('Settings'));

  expect(screen.getByText('Language')).toBeOnTheScreen();
  expect(mockBack).toHaveBeenCalled();
});
