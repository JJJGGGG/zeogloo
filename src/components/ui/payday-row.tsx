import { PaydayPicker } from '@/components/ui/payday-picker';
import { SettingsRow } from '@/components/ui/settings-row';
import { useT } from '@/i18n';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

type PaydayRowProps = {
  payday: number | null;
  onPick: (day: number) => Promise<void>;
};

/** The payday setting: shows the day and opens the picker to change it. */
export function PaydayRow({ payday, onPick }: PaydayRowProps) {
  const t = useT();
  const [picking, setPicking] = useState(false);

  async function pick(day: number) {
    await onPick(day);
    AccessibilityInfo.announceForAccessibility(t.settings.paydaySaved(day));
  }

  return (
    <>
      <SettingsRow
        label={t.settings.payday}
        value={payday === null ? t.settings.paydayUnset : t.settings.paydayValue(payday)}
        onPress={() => setPicking(true)}
      />
      {picking && <PaydayPicker payday={payday} onPick={pick} onClose={() => setPicking(false)} />}
    </>
  );
}
