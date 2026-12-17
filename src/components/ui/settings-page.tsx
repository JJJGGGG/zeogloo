import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { useT } from '@/i18n';
import { space } from '@/theme';
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

type SettingsPageProps = {
  title: string;
  onBack: () => void;
  children: ReactNode;
};

/** One group of settings, with the way back to the list of groups. */
export function SettingsPage({ title, onBack, children }: SettingsPageProps) {
  const t = useT();
  return (
    <Screen scroll style={styles.page}>
      <View style={styles.back}>
        <Button variant="tertiary" icon="chevron-left" label={t.screens.settings} onPress={onBack} />
      </View>
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: space[3] },
  back: { alignItems: 'flex-start' },
});
