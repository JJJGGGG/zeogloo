import { isSetupDone, SetupProgress, type SetupStep } from '@/components/ui/setup-progress';
import { type Messages, useT } from '@/i18n';
import type { ReactNode } from 'react';

type MigrationsStatus = { success: boolean; failed: boolean };
type ModelStatus = { isReady: boolean; failed: boolean; downloadProgress: number; isPreparing: boolean };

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

function modelStep(label: string, { isReady, failed, downloadProgress, isPreparing }: ModelStatus): SetupStep {
  return { label, isReady, failed, progress: downloadProgress, isPreparing };
}

/** Shows the setup progress until the database is migrated and both models are loaded. */
export function SetupGate({ children, ...status }: SetupGateProps) {
  const { migrations, speech, language } = status;
  const t = useT();

  const steps: SetupStep[] = [
    { label: t.setup.database, isReady: migrations.success, failed: migrations.failed },
    modelStep(t.setup.voiceModel, speech),
    modelStep(t.setup.agentModel, language),
  ];

  if (isSetupDone(steps)) return children;
  return <SetupProgress steps={steps} failureMessage={failureMessage(t, status)} />;
}
