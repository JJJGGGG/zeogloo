import { AppText } from '@/components/ui/app-text';
import { useT } from '@/i18n';
import { color, elevation, radius, space } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, View } from 'react-native';

const SIZE = 60;

export function AgentLauncher({ onPress }: { onPress: () => void }) {
  const t = useT();
  return (
    <View style={styles.slot}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.agent.launcherLabel}
        accessibilityHint={t.agent.launcherHint}
        onPress={onPress}
        style={styles.target}>
        {({ pressed }) => (
          <>
            {/* Sparkles, not a mic: tapping opens the assistant and records nothing. */}
            <View
              style={[
                styles.button,
                elevation[2],
                { backgroundColor: pressed ? color.action.primaryPressed : color.action.primary },
              ]}>
              <MaterialCommunityIcons name="creation" size={28} color={color.text.onAccent} />
            </View>
            <AppText variant="caption" tone="secondary">
              {t.agent.assistant}
            </AppText>
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, alignItems: 'center' },
  // Raised above the bar, leaving room for the word under the circle.
  target: { alignItems: 'center', gap: space[1], marginTop: -space[6] },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.full,
    // Ink ring gives the green control a 3:1 boundary against white.
    borderWidth: 2,
    borderColor: color.surface.inverse,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
