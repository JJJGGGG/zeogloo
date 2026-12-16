import { DrawerFooter, type VersionInfo } from './drawer-footer';
import { TAB_BAR_HEIGHT } from '@/components/ui/screen';
import { SettingsProviders } from '@/test/providers';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const BOTTOM_INSET = 34;
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: BOTTOM_INSET },
};

const normalBuild: VersionInfo = { version: '1.0.0', buildNumber: '7', buildLabel: null };

function renderFooter(versionInfo: VersionInfo = normalBuild) {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SettingsProviders>
        <DrawerFooter versionInfo={versionInfo} />
      </SettingsProviders>
    </SafeAreaProvider>,
  );
}

it('keeps the version line above the record bar', async () => {
  await renderFooter();

  const footer = screen.getByTestId('drawer-footer');
  expect(footer).toHaveTextContent('Versión', { exact: false });
  expect(StyleSheet.flatten(footer.props.style).paddingBottom).toBeGreaterThanOrEqual(TAB_BAR_HEIGHT + BOTTOM_INSET);
});

it('shows the version and build number', async () => {
  await renderFooter();

  expect(screen.getByText('Versión 1.0.0 (7)')).toBeOnTheScreen();
});

it('appends the build label in a variant build', async () => {
  await renderFooter({ ...normalBuild, buildLabel: 'BENCH' });

  expect(screen.getByText('Versión 1.0.0 (7) · BENCH')).toBeOnTheScreen();
});

it('leaves out a missing build number', async () => {
  await renderFooter({ ...normalBuild, buildNumber: null });

  expect(screen.getByText('Versión 1.0.0')).toBeOnTheScreen();
});

it('shows no version line without a version', async () => {
  await renderFooter({ version: null, buildNumber: null, buildLabel: 'BENCH' });

  expect(screen.queryByText(/Versión/)).toBeNull();
});
