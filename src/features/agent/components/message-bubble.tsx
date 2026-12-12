import { AppText } from '@/components/ui/app-text';
import { useT } from '@/i18n';
import { color, radius, space } from '@/theme';
import { StyleSheet, View } from 'react-native';
import { type Message, visibleContent } from '../model';

/** Only user and assistant messages with visible text are shown. */
export function isDisplayable(message: Message): boolean {
  return (message.role === 'user' || message.role === 'assistant') && visibleContent(message.content).length > 0;
}

type MessageBubbleProps = {
  message: Message;
  streaming?: boolean;
};

export function MessageBubble({ message, streaming }: MessageBubbleProps) {
  const t = useT();
  const isUser = message.role === 'user';
  const text = visibleContent(message.content);
  if (!text) return null;

  return (
    <View
      accessible
      accessibilityLabel={`${isUser ? t.agent.you : t.agent.assistant}: ${text}`}
      style={[styles.bubble, isUser ? styles.user : styles.assistant, streaming && styles.streaming]}>
      {/* The bubble is sized to its text, and Android can size it a fraction of a pixel too narrow, which wraps the
          last word, sometimes out of sight. The hair space adds that room, and a space at the end of a line doesn't
          wrap. The simple break strategy stays: it stops the clipping for some phrases, and the hair space was checked
          on a phone together with it (SCRUM-37). */}
      <AppText variant="body" textBreakStrategy="simple">
        {`${text}\u200A`}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: '85%',
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radius.md,
  },
  user: { alignSelf: 'flex-end', backgroundColor: color.surface.muted },
  assistant: {
    alignSelf: 'flex-start',
    backgroundColor: color.surface.default,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.subtle,
  },
  streaming: { opacity: 0.7 },
});
