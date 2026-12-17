import { LanguageToggle } from '@/components/ui/language-toggle';
import { SettingsPage } from '@/components/ui/settings-page';
import { useLanguageSetting } from '@/hooks/use-language-setting';
import { useT } from '@/i18n';
import { useRouter } from 'expo-router';

export default function GeneralSettings() {
  const t = useT();
  const router = useRouter();
  const { language, setLanguage } = useLanguageSetting();
  return (
    <SettingsPage title={t.settings.general} onBack={() => router.back()}>
      <LanguageToggle language={language} onChange={setLanguage} />
    </SettingsPage>
  );
}
