import { Screen } from '@/components/ui/screen';
import { SettingsRow } from '@/components/ui/settings-row';
import { useT } from '@/i18n';
import { space } from '@/theme';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

export default function SettingsIndex() {
  const t = useT();
  const router = useRouter();
  return (
    <Screen scroll style={styles.rows}>
      <SettingsRow label={t.settings.general} value={t.settings.language} onPress={() => router.push('/ajustes/general')} />
      <SettingsRow label={t.screens.balance} value={t.settings.payday} onPress={() => router.push('/ajustes/balance')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space[3] },
});
