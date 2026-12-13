import { AppText } from '@/components/ui/app-text';
import { InlineBanner } from '@/components/ui/inline-banner';
import { Messages, useT } from '@/i18n';
import { color, space } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type ComponentRef, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVoiceAgent } from '../hooks';
import { AgentStatus } from './agent-status';
import { ConfirmationCard } from './confirmation-card';
import { isDisplayable, MessageBubble } from './message-bubble';
import { VoiceButton } from './voice-button';

type VoiceAgent = ReturnType<typeof useVoiceAgent>;

function describeError(err: unknown, t: Messages): string {
  if (err instanceof Error && /permission/i.test(err.message)) {
    return t.agent.errorPermission;
  }
  return t.agent.errorGeneric;
}

function Transcript({ agent }: { agent: VoiceAgent }) {
  const t = useT();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { chat, partialAnswer, confirmDraft, discardDraft, changeCard } = agent;
  const visible = chat.filter((item) => item.kind === 'draft' || isDisplayable(item.message));

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.chatArea}
      onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
      {visible.length === 0 && (
        <View style={styles.intro}>
          <AppText variant="title" style={styles.center}>
            {t.agent.introTitle}
          </AppText>
          <AppText tone="secondary" style={styles.center}>
            {t.agent.introBody}
          </AppText>
        </View>
      )}
      {/* The history only grows at the end, so a message's position is a stable key. */}
      {visible.map((item, i) =>
        item.kind === 'message' ? (
          <MessageBubble key={i} message={item.message} />
        ) : (
          <ConfirmationCard
            key={`draft-${item.draft.id}`}
            draft={item.draft}
            onConfirm={(values) => confirmDraft(item.draft.id, values)}
            onDiscard={() => discardDraft(item.draft.id)}
            onCardChange={(change) => changeCard(item.draft.id, change)}
          />
        ),
      )}
      {partialAnswer ? <MessageBubble message={{ role: 'assistant', content: partialAnswer }} streaming /> : null}
    </ScrollView>
  );
}

/** Pinned above the chat, so it stays in sight as the history grows. */
function HistoryNotice() {
  const t = useT();
  return (
    <View style={styles.notice}>
      <MaterialCommunityIcons name="history" size={16} color={color.text.secondary} />
      <AppText variant="caption" tone="secondary" style={styles.noticeText}>
        {t.agent.historyNotice}
      </AppText>
    </View>
  );
}

function ControlBar({ agent }: { agent: VoiceAgent }) {
  const t = useT();
  const { phase, error, dismissError, draftOpen, startListening, stopListening } = agent;
  return (
    <View style={styles.controlBar}>
      {phase === 'error' && error != null && (
        <InlineBanner tone="danger" message={describeError(error, t)} actionLabel={t.agent.retry} onAction={dismissError} />
      )}
      <AgentStatus phase={phase} />
      {/* Above the button, like the status line, so the button doesn't move under the finger. */}
      {draftOpen && (
        <AppText variant="label" tone="secondary" style={styles.center}>
          {t.agent.captionDraftOpen}
        </AppText>
      )}
      <VoiceButton phase={phase} locked={draftOpen} onPressIn={startListening} onPressOut={stopListening} />
    </View>
  );
}

/** Record an expense by voice: the agent stages a draft and the user confirms it in the card. */
export function VoiceAgentScreen() {
  const insets = useSafeAreaInsets();
  const agent = useVoiceAgent();
  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <HistoryNotice />
      <Transcript agent={agent} />
      <ControlBar agent={agent} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.background.canvas },
  chatArea: { padding: space[4], gap: space[3] },
  intro: { gap: space[2], paddingBottom: space[8], paddingHorizontal: space[4] },
  center: { textAlign: 'center' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    paddingTop: space[2],
  },
  noticeText: { flexShrink: 1 },
  controlBar: {
    gap: space[3],
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[4],
    backgroundColor: color.surface.default,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.subtle,
  },
});
