import { isSetupDone, SetupProgress, type SetupStep } from '@/components/ui/setup-progress';
import { type Messages, useT } from '@/i18n';
import type { ReactNode } from 'react';

type MigrationsStatus = { success: boolean; failed: boolean };
type ModelStatus = {
  isReady: boolean;
  failed: boolean;
  downloadProgress: number;
  loadProgress: number;
  preparing: { current: number; total: number } | null;
};

type SetupGateProps = {
  migrations: MigrationsStatus;
  speech: ModelStatus;
  language: ModelStatus;
  children: ReactNode;
};

/** One generic message for the failure, if any; the database comes first because the app can't run without it. */
function failureMessage(t: Messages, { migrations, speech, language }: Omit<SetupGateProps, 'children'>): string | null {
  if (migrations.failed) return t.setup.dbFailed;
  if (speech.failed || language.failed) return t.setup.failed;
  return null;
}

// A model downloads, then loads, and may then prepare. A phase that can't be measured gets a sliding bar.
function modelStep(t: Messages, label: string, model: ModelStatus): SetupStep {
  const { isReady, failed, downloadProgress, loadProgress, preparing } = model;
  const step = { label, isReady, failed };
  const { downloading, loading } = t.setup.status;
  if (preparing) {
    return { ...step, detail: t.setup.status.preparing(preparing.current, preparing.total), bar: 'sliding' };
  }
  if (downloadProgress < 100) {
    return { ...step, detail: `${downloading} ${Math.round(downloadProgress)}%`, bar: downloadProgress };
  }
  // At 100 there is still work left, so it goes back to the sliding bar.
  if (loadProgress > 0 && loadProgress < 100) return { ...step, detail: `${loading} ${Math.round(loadProgress)}%`, bar: loadProgress };
  return { ...step, detail: loading, bar: 'sliding' };
}

/** Shows the setup progress until the database is migrated and both models are loaded. */
export function SetupGate({ children, ...status }: SetupGateProps) {
  const { migrations, speech, language } = status;
  const t = useT();

  const steps: SetupStep[] = [
    { label: t.setup.database, isReady: migrations.success, failed: migrations.failed },
    modelStep(t, t.setup.voiceModel, speech),
    modelStep(t, t.setup.agentModel, language),
  ];

  if (isSetupDone(steps)) return children;
  return <SetupProgress steps={steps} failureMessage={failureMessage(t, status)} />;
}
