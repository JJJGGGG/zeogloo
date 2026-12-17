import { AgentProvider } from '@/features/agent';
import { LanguageSettingProvider } from '@/hooks/use-language-setting';
import { MaskSettingProvider } from '@/hooks/use-mask-setting';
import { PaydaySettingProvider } from '@/hooks/use-payday-setting';
import { QueryProvider } from '@/hooks/QueryProvider';
import { ServicesProvider } from '@/hooks/ServicesProvider';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { navigationTheme } from '@/theme/navigation-theme';
import { paperTheme } from '@/theme/paper-theme';
import { Slot, SplashScreen, ThemeProvider } from 'expo-router';
import { PaperProvider } from 'react-native-paper';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <PaperProvider
      settings={{
        icon: (props) => <MaterialCommunityIcons {...props} />,
      }}
      theme={paperTheme}>
      <ThemeProvider value={navigationTheme}>
      <QueryProvider>
      <ServicesProvider>
        <LanguageSettingProvider>
          <MaskSettingProvider>
            <PaydaySettingProvider>
              <AgentProvider>
                <Slot />
              </AgentProvider>
            </PaydaySettingProvider>
          </MaskSettingProvider>
        </LanguageSettingProvider>
      </ServicesProvider>
      </QueryProvider>
      </ThemeProvider>
    </PaperProvider>
  );
}
