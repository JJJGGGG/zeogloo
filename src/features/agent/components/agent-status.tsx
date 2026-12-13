import { AppText } from '@/components/ui/app-text';
import { Messages, useT } from '@/i18n';
import { color, space } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import type { AgentPhase } from '../model';

type Label = { icon: 'microphone' | 'text-recognition' | 'brain'; text: string };

/** What the agent is doing; nothing while it waits for the user. */
function activityFor(phase: AgentPhase, t: Messages): Label | undefined {
  switch (phase) {
    case 'listening':
      return { icon: 'microphone', text: t.agent.statusListening };
    case 'transcribing':
      return { icon: 'text-recognition', text: t.agent.statusTranscribing };
    case 'processing':
      return { icon: 'brain', text: t.agent.statusProcessing };
    default:
      return undefined;
  }
}

/** Mounted only while listening, so it always starts from zero. */
function ListeningTimer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <AppText variant="caption" tone="tertiary" style={styles.timer}>
      {`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
    </AppText>
  );
}

type AgentStatusProps = {
  phase: AgentPhase;
  // A draft is waiting in the ConfirmationCard, so the mic is off.
  locked: boolean;
};

/** The one line above the mic button: what the agent is doing or, while it waits, what to do. */
export function AgentStatus({ phase, locked }: AgentStatusProps) {
  const t = useT();
  const activity = activityFor(phase, t);
  // Everything but the idle hint is announced, so the hint isn't read out after every message.
  const announcement = activity?.text ?? (locked ? t.agent.captionDraftOpen : undefined);

  useEffect(() => {
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);

  return (
    <View style={styles.row} accessibilityLiveRegion={announcement ? 'polite' : 'none'}>
      {activity && <MaterialCommunityIcons name={activity.icon} size={16} color={color.text.secondary} />}
      <AppText variant="label" tone="secondary" style={styles.text}>
        {announcement ?? t.agent.captionIdle}
      </AppText>
      {phase === 'listening' && <ListeningTimer />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] },
  text: { flexShrink: 1, textAlign: 'center' },
  timer: { fontVariant: ['tabular-nums'] },
});
