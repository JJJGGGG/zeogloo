import { AppText } from '@/components/ui/app-text';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Language } from '@/domain/language';
import { messages, useT } from '@/i18n';
import { space } from '@/theme';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

// Language names are written in their own language so they can be found from either one.
const OPTIONS: { value: Language; label: string }[] = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
];

/** App-wide language: UI copy, Whisper language and prompt, agent replies, money and date formatting. */
type LanguageToggleProps = {
  language: Language;
  onChange: (language: Language) => Promise<void>;
};

export function LanguageToggle({ language, onChange }: LanguageToggleProps) {
  const t = useT();

  async function change(next: Language) {
    if (next === language) return;
    await onChange(next);
    AccessibilityInfo.announceForAccessibility(messages[next].settings.languageChanged);
  }

  return (
    <View style={styles.root}>
      <AppText variant="label" tone="secondary" accessibilityRole="header">
        {t.settings.language}
      </AppText>
      <SegmentedControl value={language} options={OPTIONS} onChange={change} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
});
