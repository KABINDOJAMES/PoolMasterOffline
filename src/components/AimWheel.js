import React, { useRef, useEffect } from 'react';
import { View, Text, PanResponder, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../constants/theme';

const TICK_COUNT = 23;
const TICK_SPACING = 12;

export default function AimWheel({ aimAngle, onChangeAim, disabled }) {
  const stateRef = useRef({ aimAngle, onChangeAim, disabled });
  const startAngleRef = useRef(aimAngle);
  const lastHapticTickRef = useRef(0);

  useEffect(() => {
    stateRef.current = { aimAngle, onChangeAim, disabled };
  });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !stateRef.current.disabled,
      onMoveShouldSetPanResponder: () => !stateRef.current.disabled,
      onPanResponderGrant: () => {
        startAngleRef.current = stateRef.current.aimAngle;
        lastHapticTickRef.current = Math.round(stateRef.current.aimAngle / 0.035);
      },
      onPanResponderMove: (_, gestureState) => {
        if (stateRef.current.disabled) return;
        const dx = gestureState.dx;
        const sensitivity = Math.abs(dx) < 45 ? 0.0014 : 0.0032;
        const nextAngle = startAngleRef.current + dx * sensitivity;
        stateRef.current.onChangeAim(nextAngle);

        const tickIndex = Math.round(nextAngle / 0.035);
        if (tickIndex !== lastHapticTickRef.current) {
          lastHapticTickRef.current = tickIndex;
          Haptics.selectionAsync().catch(() => {});
        }
      },
    })
  ).current;

  const phase = (((aimAngle * 260) % TICK_SPACING) + TICK_SPACING) % TICK_SPACING;
  const deg = (((aimAngle * 180) / Math.PI) % 360 + 360) % 360;

  return (
    <View style={[styles.wrapper, disabled && styles.disabled]}>
      <View style={styles.labelRow}>
        <Text style={styles.hintText}>◀ FINE AIM WHEEL ▶</Text>
        <Text style={styles.angleText}>{deg.toFixed(1)}°</Text>
      </View>

      <View style={styles.wheelTrack} {...panResponder.panHandlers}>
        <View style={[styles.ticksContainer, { transform: [{ translateX: phase - TICK_SPACING / 2 }] }]}>
          {Array.from({ length: TICK_COUNT }).map((_, idx) => {
            const isMajor = idx % 4 === 0;
            return (
              <View key={idx} style={[styles.tick, isMajor ? styles.majorTick : styles.minorTick]} />
            );
          })}
        </View>
        <View style={styles.centerNeedle} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  disabled: { opacity: 0.4 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  hintText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  angleText: {
    color: COLORS.goldLight,
    fontSize: 10,
    fontWeight: '800',
  },
  wheelTrack: {
    height: 36,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ticksContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TICK_SPACING - 2,
  },
  tick: { width: 2, borderRadius: 1 },
  majorTick: { height: 18, backgroundColor: COLORS.textPrimary },
  minorTick: { height: 10, backgroundColor: '#475569' },
  centerNeedle: {
    position: 'absolute',
    width: 3,
    height: 28,
    borderRadius: 2,
    backgroundColor: COLORS.neonGreen,
  },
});