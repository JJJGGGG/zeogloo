import { Button } from '@/components/ui/button';
import { useRecordBarInset } from '@/components/ui/screen';
import { useT } from '@/i18n';
import { color, elevation, minTouchTarget, radius, space } from '@/theme';
import { StyleSheet, View } from 'react-native';

/** How much of a list's bottom the floating button covers, so the last row can be scrolled clear of it. */
export const ADD_BUTTON_CLEARANCE = minTouchTarget + space[4];

/**
 * Floats at the bottom right, above the record bar, and opens the form to record an expense by hand;
 * the route decides where that is. It isn't green: the record button is the screen's one green element.
 */
export function AddMovementButton({ onPress }: { onPress: () => void }) {
  const t = useT();
  const recordBarInset = useRecordBarInset();
  return (
    <View style={[styles.floating, { bottom: recordBarInset + space[4] }]}>
      <Button
        variant="floating"
        icon="plus"
        label={t.movements.addShort}
        accessibilityLabel={t.movements.add}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Android casts the shadow from this view's own background, so it has the button's shape and fill.
  floating: {
    position: 'absolute',
    right: space[4],
    borderRadius: radius.lg,
    backgroundColor: color.surface.default,
    ...elevation[2],
  },
});
