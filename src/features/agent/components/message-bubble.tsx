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
      {/* Android's default line breaking can wrap the last word when the text is drawn, after the bubble was sized
          for fewer lines, and the extra line is clipped (SCRUM-37). */}
      <AppText variant="body" textBreakStrategy="simple">
        {text}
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
