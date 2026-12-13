import { useT } from '@/i18n';
import { color, elevation, radius } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Pressable, StyleSheet, View } from 'react-native';
import type { AgentPhase } from '../model';


type VoiceButtonProps = {
  phase: AgentPhase;
  // A draft is waiting in the ConfirmationCard: the user saves or discards it before talking again.
  locked?: boolean;
  onPressIn: () => void;
  onPressOut: () => void;
};

const SIZE = 72;

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

export function VoiceButton({ phase, locked = false, onPressIn, onPressOut }: VoiceButtonProps) {
  const listening = phase === 'listening';
  const busy = phase === 'transcribing' || phase === 'processing';
  const disabled = busy || locked;
  const reduceMotion = useReduceMotion();
  const t = useT();
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!listening || reduceMotion) {
      pulse.setValue(listening ? 1 : 0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, reduceMotion, pulse]);

  return (
    <View style={styles.stage}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          {
            opacity: pulse,
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }],
          },
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listening ? t.agent.buttonListening : locked ? t.agent.captionDraftOpen : t.agent.buttonIdle}
        accessibilityState={{ disabled, busy }}
        disabled={disabled}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={({ pressed }) => [
          styles.button,
          disabled ? styles.busy : elevation[2],
          !disabled && { backgroundColor: pressed || listening ? color.action.primaryPressed : color.action.primary },
        ]}>
        {busy ? (
          <ActivityIndicator color={color.text.secondary} />
        ) : locked ? (
          <MaterialCommunityIcons name="microphone-off" size={32} color={color.text.secondary} />
        ) : (
          <MaterialCommunityIcons name={listening ? 'stop' : 'microphone'} size={32} color={color.text.onAccent} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { width: SIZE * 1.4, height: SIZE * 1.4, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    borderRadius: radius.full,
    backgroundColor: color.action.primary,
    opacity: 0.35,
  },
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
  busy: { backgroundColor: color.surface.muted, borderColor: color.border.strong },
});
