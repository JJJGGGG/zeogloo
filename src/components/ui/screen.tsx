import { color, space } from '@/theme';
import { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Height of the bottom tab bar, which holds the record button (the record bar), without the safe-area inset. */
export const TAB_BAR_HEIGHT = 72;

/** Space the floating record bar takes at the bottom of the screen: its height plus the bottom safe-area inset. */
export function useRecordBarInset() {
  return TAB_BAR_HEIGHT + useSafeAreaInsets().bottom;
}

type ScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  /** Adds the gutter padding. Off for edge-to-edge lists. */
  padded?: boolean;
  /** Reserves space for the floating tab bar. */
  withTabBar?: boolean;
  style?: ViewStyle;
};

export function Screen({ children, scroll, padded = true, withTabBar = true, style }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const recordBarInset = useRecordBarInset();
  const bottom = withTabBar ? recordBarInset : insets.bottom;
  const inner = [padded && styles.padded, { paddingBottom: bottom + (padded ? space[4] : 0) }, style];

  if (scroll) {
    return (
      <ScrollView style={styles.root} contentContainerStyle={inner}>
        {children}
      </ScrollView>
    );
  }
  return <View style={[styles.root, ...inner]}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background.canvas },
  padded: { paddingHorizontal: space[4], paddingTop: space[4] },
});
