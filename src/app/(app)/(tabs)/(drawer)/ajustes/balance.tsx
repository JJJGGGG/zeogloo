import { PaydayRow } from '@/components/ui/payday-row';
import { SettingsPage } from '@/components/ui/settings-page';
import { usePaydaySetting } from '@/hooks/use-payday-setting';
import { useT } from '@/i18n';
import { useRouter } from 'expo-router';

export default function BalanceSettings() {
  const t = useT();
  const router = useRouter();
  const { payday, setPayday } = usePaydaySetting();
  return (
    <SettingsPage title={t.screens.balance} onBack={() => router.back()}>
      <PaydayRow payday={payday} onPick={setPayday} />
    </SettingsPage>
  );
}
