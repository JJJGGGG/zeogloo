import { PrivacyBadge } from '@/components/ui/privacy-controls';
import { useT } from '@/i18n';
import { color, type } from '@/theme';
import { Stack } from 'expo-router';

/** The app's root navigator: the tabs and the modals. Rendered inside the language provider so their titles follow the language setting. */
export function RootStack() {
  const t = useT();
  const modal = {
    presentation: 'modal',
    animation: 'slide_from_bottom',
    headerShown: true,
    headerTitleStyle: type.heading,
    headerTintColor: color.text.primary,
    headerRight: () => <PrivacyBadge />,
  } as const;
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="agent-chat-modal" options={{ ...modal, title: t.screens.recordExpense }} />
      <Stack.Screen name="movement-form-modal" options={{ ...modal, title: t.screens.newMovement }} />
    </Stack>
  );
}
