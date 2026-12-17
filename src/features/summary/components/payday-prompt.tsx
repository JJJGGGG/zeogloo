import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PaydayPicker } from '@/components/ui/payday-picker';
import { useT } from '@/i18n';
import { space } from '@/theme';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

/** Asks for the payday: without it there are no periods to show. */
export function PaydayPrompt({ onPick }: { onPick: (day: number) => Promise<void> }) {
  const t = useT();
  const [picking, setPicking] = useState(false);
  return (
    <View style={styles.root}>
      <EmptyState icon="calendar-month-outline" title={t.summary.paydayTitle} description={t.summary.paydayBody} />
      {/* Not the green fill: the record button already is this screen's one green element. */}
      <Button variant="secondary" label={t.summary.choosePayday} onPress={() => setPicking(true)} />
      {picking && <PaydayPicker payday={null} onPick={onPick} onClose={() => setPicking(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: space[2] },
});
