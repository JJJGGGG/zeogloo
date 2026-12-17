import { color } from '@/theme';
import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

/** A centered spinner for content that is still loading; `label` says what. */
export function LoadingState({ label }: { label: string }) {
  // The spinner has no text a live region could read, so the loading state is announced once.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(label);
  }, [label]);

  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={color.text.accent} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
