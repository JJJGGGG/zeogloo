import { AgentLauncher } from '@/features/agent';
import { useRecordBarInset } from '@/components/ui/screen';
import { useT } from '@/i18n';
import { color } from '@/theme';
import { Tabs, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TabLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const recordBarInset = useRecordBarInset();
  const t = useT();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: [styles.tabBar, { height: recordBarInset, paddingBottom: insets.bottom }],
      }}
    >
      <Tabs.Screen
        name="(drawer)"
        options={{
          title: t.screens.home,
          // Not `href: null`: since expo-router 58 that hides the tab, and a focused hidden tab redirects to agent-trigger.
          tabBarButton: () => null,
          // The empty item would still take half the bar and push the launcher off center.
          tabBarItemStyle: styles.hiddenTab,
        }}
      />

      <Tabs.Screen
        name="agent-trigger"
        options={{
          title: '',
          tabBarButton: () => <AgentLauncher onPress={() => router.push('/agent-chat-modal')} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  hiddenTab: { display: 'none' },
  tabBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.subtle,
    backgroundColor: color.surface.default,
  },
});
