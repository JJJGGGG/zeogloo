import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { InlineBanner } from '@/components/ui/inline-banner';
import { useT } from '@/i18n';
import { color, radius, space } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type SetupStepStatus = 'pending' | 'active' | 'done' | 'error';

export type SetupStep = {
  label: string;
  isReady: boolean;
  /** What the step is doing now, shown in place of the generic status. */
  detail?: string;
  /** 0–100, or `sliding` while there is nothing to measure. */
  bar?: number | 'sliding';
  failed: boolean;
};

function statusOf(step: SetupStep): SetupStepStatus {
  if (step.failed) return 'error';
  return step.isReady ? 'done' : 'active';
}

export function isSetupDone(steps: SetupStep[]): boolean {
  return steps.every((step) => statusOf(step) === 'done');
}

function ProgressBar({ value }: { value: number }) {
  const clamped = Math.min(Math.max(value, 0), 100);
  const [width] = useState(() => new Animated.Value(clamped));

  useEffect(() => {
    Animated.timing(width, { toValue: clamped, duration: 300, useNativeDriver: false }).start();
  }, [clamped, width]);

  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}>
      <Animated.View
        style={[styles.fill, { width: width.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]}
      />
    </View>
  );
}

// How much of the track the sliding piece covers.
const SLIDER_SHARE = 0.4;

function SlidingBar() {
  const [trackWidth, setTrackWidth] = useState(0);
  const [position] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const timing = { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true };
    const loop = Animated.loop(Animated.timing(position, timing));
    loop.start();
    return () => loop.stop();
  }, [position]);

  const translateX = position.interpolate({ inputRange: [0, 1], outputRange: [-SLIDER_SHARE * trackWidth, trackWidth] });

  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.fill, styles.slider, { transform: [{ translateX }] }]} />
    </View>
  );
}

const STATUS_ICON = {
  pending: { name: 'circle-outline', color: color.text.tertiary },
  active: { name: 'progress-download', color: color.text.primary },
  done: { name: 'check-circle', color: color.status.success.text },
  error: { name: 'alert-circle', color: color.status.danger.text },
} as const;

type SetupProgressProps = {
  steps: SetupStep[];
  /** Shown once below the steps when setup failed. */
  failureMessage: string | null;
};

export function SetupProgress({ steps, failureMessage }: SetupProgressProps) {
  const insets = useSafeAreaInsets();
  const t = useT();

  return (
    <View style={[styles.root, { paddingTop: insets.top + space[8], paddingBottom: insets.bottom + space[4] }]}>
      <View style={styles.header}>
        <MaterialCommunityIcons name="shield-lock-outline" size={32} color={color.text.accent} />
        <AppText variant="title" accessibilityRole="header">
          {t.setup.title}
        </AppText>
        <AppText tone="secondary">
          {t.setup.body}
        </AppText>
      </View>

      <Card>
        {steps.map((setupStep, i) => {
          const step = { ...setupStep, status: statusOf(setupStep) };
          const icon = STATUS_ICON[step.status];
          const text = step.status === 'active' && step.detail ? step.detail : t.setup.status[step.status];
          return (
            <View
              key={step.label}
              style={[styles.step, i > 0 && styles.stepDivider]}
              accessible
              accessibilityLabel={`${step.label}: ${text}`}>
              <View style={styles.stepRow}>
                <MaterialCommunityIcons name={icon.name} size={20} color={icon.color} />
                <AppText variant="bodyStrong" style={styles.flex}>
                  {step.label}
                </AppText>
                <AppText variant="caption" tone={step.status === 'error' ? 'danger' : 'tertiary'}>
                  {text}
                </AppText>
              </View>
              {step.status === 'active' && step.bar === 'sliding' && <SlidingBar />}
              {step.status === 'active' && typeof step.bar === 'number' && <ProgressBar value={step.bar} />}
            </View>
          );
        })}
      </Card>

      {failureMessage !== null && <InlineBanner tone="danger" message={failureMessage} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background.canvas, paddingHorizontal: space[4], gap: space[6] },
  header: { gap: space[2] },
  step: { gap: space[2], paddingVertical: space[3] },
  stepDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border.subtle },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  // Green fill on an ink-tinted track so the bar reads against white.
  track: { height: 8, borderRadius: radius.full, backgroundColor: 'rgba(17, 24, 39, 0.15)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full, backgroundColor: color.action.primary },
  slider: { width: `${SLIDER_SHARE * 100}%` },
});
