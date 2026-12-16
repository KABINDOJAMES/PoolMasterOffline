import React, { useRef, useEffect } from 'react';
import { View, PanResponder, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../constants/theme';

const SEGMENTS = 12;
const TRACK_HEIGHT = 220;

export default function PowerPuller({
  disabled,
  pullRatio,
  onPullChange,
  onReleaseShot,
  height = TRACK_HEIGHT,
}) {
  const latestRatioRef = useRef(0);
  const startRatioRef = useRef(0);
  const lastHapticStepRef = useRef(0);
  const trackHeightRef = useRef(height);

  const propsRef = useRef({ disabled, onPullChange, onReleaseShot });
  useEffect(() => {
    propsRef.current = { disabled, onPullChange, onReleaseShot };
  });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !propsRef.current.disabled,
      onMoveShouldSetPanResponder: () => !propsRef.current.disabled,
      onPanResponderGrant: () => {
        latestRatioRef.current = 0;
        startRatioRef.current = 0;
        lastHapticStepRef.current = 0;
        propsRef.current.onPullChange(0);
      },
      onPanResponderMove: (_, gestureState) => {
        if (propsRef.current.disabled) return;
        const dy = Math.max(0, gestureState.dy);
        const ratio = Math.max(0, Math.min(1, dy / trackHeightRef.current));
        latestRatioRef.current = ratio;
        propsRef.current.onPullChange(ratio);

        const step = Math.floor(ratio * SEGMENTS);
        if (step !== lastHapticStepRef.current) {
          lastHapticStepRef.current = step;
          Haptics.selectionAsync().catch(() => {});
        }
      },
      onPanResponderRelease: () => {
        if (propsRef.current.disabled) return;
        const finalPower = latestRatioRef.current;
        latestRatioRef.current = 0;
        startRatioRef.current = 0;
        propsRef.current.onPullChange(0);
        if (finalPower >= 0.08) {
          propsRef.current.onReleaseShot(finalPower);
        }
      },
      onPanResponderTerminate: () => {
        latestRatioRef.current = 0;
        startRatioRef.current = 0;
        propsRef.current.onPullChange(0);
      },
    })
  ).current;

  const filledSegments = Math.round(pullRatio * SEGMENTS);
  const fillColor =
    pullRatio > 0.78
      ? COLORS.powerFillHigh
      : pullRatio > 0.4
      ? COLORS.powerFillMid
      : COLORS.powerFillLow;

  const segments = Array.from({ length: SEGMENTS }).map((_, idx) => {
    const isFilled = idx < filledSegments;
    return (
      <View
        key={idx}
        style={[
          styles.segment,
          {
            backgroundColor: isFilled ? fillColor : COLORS.powerTrack,
          },
        ]}
      />
    );
  });

  return (
    <View style={[styles.container, disabled && styles.disabled]}>
      <View
        style={[styles.track, { height }]}
        onLayout={(e) => {
          trackHeightRef.current = Math.max(1, e.nativeEvent.layout.height - 6);
        }}
        {...panResponder.panHandlers}
      >
        {segments}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 30,          // was 26 → slight bump
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.42,
  },
  track: {
    width: 26,          // was 22 → slight bump
    borderRadius: 9,
    backgroundColor: '#1E293B',
    padding: 2.5,
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 2.5,
    borderWidth: 1.4,
    borderColor: '#475569',
  },
  segment: {
    flex: 1,
    borderRadius: 4,
  },
});