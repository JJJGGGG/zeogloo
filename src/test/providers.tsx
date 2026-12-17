import { LanguageSettingProvider } from '@/hooks/use-language-setting';
import { MaskSettingProvider } from '@/hooks/use-mask-setting';
import { PaydaySettingProvider } from '@/hooks/use-payday-setting';
import type { ReactNode } from 'react';

export function SettingsProviders({ children }: { children: ReactNode }) {
  return (
    <LanguageSettingProvider>
      <MaskSettingProvider>
        <PaydaySettingProvider>{children}</PaydaySettingProvider>
      </MaskSettingProvider>
    </LanguageSettingProvider>
  );
}
