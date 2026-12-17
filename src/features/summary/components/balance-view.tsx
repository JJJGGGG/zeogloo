import { InlineBanner } from '@/components/ui/inline-banner';
import { usePaydaySetting } from '@/hooks/use-payday-setting';
import { useT } from '@/i18n';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { PaydayPrompt } from './payday-prompt';
import { PeriodOverview } from './period-overview';

/** The Balance screen's content: the current period, or the question for the payday that defines it. */
export function BalanceView() {
  const t = useT();
  const { payday, setPayday } = usePaydaySetting();
  // Only after answering the prompt, to say where the answer can be changed.
  const [showNotice, setShowNotice] = useState(false);

  async function pick(day: number) {
    await setPayday(day);
    setShowNotice(true);
    AccessibilityInfo.announceForAccessibility(`${t.settings.paydaySaved(day)}. ${t.summary.changeInSettings}`);
  }

  if (payday === null) return <PaydayPrompt onPick={pick} />;
  return (
    <>
      {showNotice && (
        <InlineBanner
          tone="success"
          message={t.summary.changeInSettings}
          actionLabel={t.summary.dismiss}
          onAction={() => setShowNotice(false)}
        />
      )}
      <PeriodOverview payday={payday} />
    </>
  );
}
