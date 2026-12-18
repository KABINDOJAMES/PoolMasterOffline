import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  useWindowDimensions,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSharedValue } from 'react-native-reanimated';
import { COLORS, TABLE, CUE_STICKS, BALL_COLORS } from '../constants/theme';
import {
  createInitialRack,
  stepPhysics,
  shootCueBall,
  findSafeCueBallSpot,
  computeAIShot,
  rollBall3D,
} from '../engine/poolPhysics';
import { evaluate8BallTurn, getRemainingCount } from '../engine/rules8Ball';
import { playGameSound } from '../utils/soundManager';
import PoolTable from '../components/PoolTable';
import PowerPuller from '../components/PowerPuller';
import AimWheel from '../components/AimWheel';

function packBalls(list) {
  return list.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    pocketed: b.pocketed,
    ux: b.u ? b.u.x : 0,
    uy: b.u ? b.u.y : 1,
    uz: b.u ? b.u.z : 0,
    vx: b.v ? b.v.x : 0,
    vy: b.v ? b.v.y : 0,
    vz: b.v ? b.v.z : 1,
  }));
}

function createEmptyDrops(count) {
  return Array.from({ length: count }, () => ({
    active: false,
    startX: 0,
    startY: 0,
    pocketX: 0,
    pocketY: 0,
    progress: 0,
  }));
}

function MiniBallIcon({ id, dimmed = false, size = 15 }) {
  const isStripe = id >= 9 && id <= 15;
  const color = BALL_COLORS[id] || '#FFFFFF';
  return (
    <View
      style={[
        styles.miniBall,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: isStripe ? '#F8FAFC' : color,
          opacity: dimmed ? 0.36 : 1,
        },
      ]}
    >
      {isStripe && (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            height: size * 0.54,
            backgroundColor: color,
          }}
        />
      )}
      <View
        style={{
          width: size * 0.54,
          height: size * 0.54,
          borderRadius: (size * 0.54) / 2,
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text
          style={{
            fontSize: size * 0.41,
            fontWeight: '900',
            color: '#0F172A',
            lineHeight: size * 0.47,
          }}
        >
          {id}
        </Text>
      </View>
      {/* Glossy highlight */}
      <View
        style={{
          position: 'absolute',
          top: size * 0.12,
          left: size * 0.18,
          width: size * 0.28,
          height: size * 0.2,
          borderRadius: size * 0.14,
          backgroundColor: 'rgba(255,255,255,0.48)',
        }}
      />
    </View>
  );
}

function PlayerHeaderGroup({ name, level = 1, group, balls, isActive, align = 'left' }) {
  const isRight = align === 'right';
  const groupIds =
    group === 'SOLIDS'
      ? [1, 2, 3, 4, 5, 6, 7]
      : group === 'STRIPES'
      ? [15, 14, 13, 12, 11, 10, 9]
      : null;

  const remainingIds = groupIds
    ? groupIds.filter((id) => {
        const b = balls.find((item) => item.id === id);
        return b && !b.pocketed;
      })
    : [];
  const eightBall = balls.find((item) => item.id === 8);
  const showEightTarget = Boolean(groupIds && remainingIds.length === 0 && eightBall && !eightBall.pocketed);

  const slots = Array.from({ length: 7 }, (_, idx) => {
    if (!groupIds) return null;
    if (showEightTarget) return idx === 0 ? { id: 8, visible: true } : null;
    const id = groupIds[idx];
    const b = balls.find((item) => item.id === id);
    return { id, visible: Boolean(b && !b.pocketed) };
  });

  return (
    <View style={[styles.playerGroup, isRight && { alignItems: 'flex-start' }]}>
      <View style={[styles.nameplateRow, isRight && { flexDirection: 'row-reverse' }]}>
        <View style={[styles.starBadge, isRight ? { marginLeft: -6 } : { marginRight: -6 }]}>
          <Ionicons name="star" size={18} color="#FACC15" />
          <Text style={styles.starNum}>{level}</Text>
        </View>
        <View
          style={[
            styles.nameBar,
            isRight
              ? { paddingLeft: 8, paddingRight: 12, alignItems: 'flex-start' }
              : { paddingLeft: 12, paddingRight: 8, alignItems: 'flex-end' },
          ]}
        >
          <Text
            style={[styles.playerNameText, !isActive && styles.playerNameInactive]}
            numberOfLines={1}
          >
            {name}
          </Text>
        </View>
      </View>

      <View style={[styles.socketsRow, isRight && { flexDirection: 'row-reverse' }]}>
        {slots.map((slot, idx) => (
          <View key={idx} style={styles.socketCircle}>
            {slot && slot.visible ? (
              <MiniBallIcon id={slot.id} size={15} dimmed={!isActive} />
            ) : (
              <View style={styles.socketDarkHole} />
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

function CurvedBallReturnRack({ balls, height, rackMovingBalls }) {
  const potted = balls.filter((b) => b.id !== 0 && b.pocketed).slice(0, 15);
  const topOffset = Math.round(height * 0.21);
  const pipeHeight = Math.max(120, height - topOffset - 4);
  const slotSize = Math.max(13, Math.min(18, (pipeHeight - 36) / 11));
  const rungCount = Math.max(5, Math.floor((pipeHeight - 32) / 18));

  return (
    <View style={[styles.rackContainer, { height }]}>
      <View style={[styles.rackAssembly, { top: topOffset, height: pipeHeight }]}>
        {/* Curved 90° ribbed chrome pipe emerging straight from the right rail */}
        <View style={styles.rackElbowOuter}>
          <View style={styles.rackElbowRib1}>
            <View style={styles.rackElbowRib2}>
              <View style={styles.rackElbowInner} />
            </View>
          </View>
        </View>

        {/* Vertical ribbed metallic ball-return trough */}
        <View style={styles.rackShaftWrap}>
          <View style={styles.rackShaft}>
            {Array.from({ length: rungCount }).map((_, idx) => (
              <View
                key={`rung-${idx}`}
                style={[styles.rackRung, { top: 10 + idx * 18 }]}
              />
            ))}

            <View style={styles.rackSlotsStack}>
              {potted.map((b) => {
                const moving = rackMovingBalls[b.id];
                const tx = moving ? moving.tx : 0;
                const ty = moving ? moving.ty : 0;
                const sc = moving ? moving.scale : 1;
                const op = moving ? moving.opacity : 1;
                return (
                  <View
                    key={b.id}
                    style={[styles.rackSlot, { width: slotSize + 2, height: slotSize + 2 }]}
                  >
                    <View
                      style={{
                        transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }],
                        opacity: op,
                      }}
                    >
                      <MiniBallIcon id={b.id} size={slotSize} />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export default function GameScreen({ config, profile, settings, onExit, onMatchComplete }) {
  const { width: screenW, height: screenH } = useWindowDimensions();

  useEffect(() => {
    RNStatusBar.setHidden(true, 'fade');
    if (Platform.OS === 'android') {
      let NavigationBar = null;
      try {
        NavigationBar = require('expo-navigation-bar');
      } catch {
        NavigationBar = null;
      }
      const navMod = NavigationBar?.default || NavigationBar;
      if (navMod) {
        if (typeof navMod.setBehaviorAsync === 'function') {
          navMod.setBehaviorAsync('overlay-swipe').catch(() => {});
        }
        if (typeof navMod.setBackgroundColorAsync === 'function') {
          navMod.setBackgroundColorAsync('#131E30').catch(() => {});
        }
      }
    }
    return () => {
      RNStatusBar.setHidden(false, 'fade');
    };
  }, []);

  const TOP_HUD_H = 58;
  const LEFT_GUTTER = 66;
  const RIGHT_GUTTER = 62;
  const BOTTOM_PAD = 8;

  const availW = screenW - LEFT_GUTTER - RIGHT_GUTTER;
  const availH = screenH - TOP_HUD_H - BOTTOM_PAD;
  const scale = Math.min(availW / TABLE.WIDTH, availH / TABLE.HEIGHT);

  const tableW = TABLE.WIDTH * scale;
  const tableH = TABLE.HEIGHT * scale;

  const equippedCue = CUE_STICKS.find((c) => c.id === profile.equippedCue) || CUE_STICKS[0];

  const [balls, setBalls] = useState(() => createInitialRack());
  const ballsRef = useRef(balls);
  const ballsSV = useSharedValue(packBalls(balls));
  const dropsRef = useRef(createEmptyDrops(balls.length));
  const pocketDropsSV = useSharedValue(createEmptyDrops(balls.length));

  const [aimAngle, setAimAngle] = useState(0);
  const aimAngleRef = useRef(aimAngle);
  useEffect(() => {
    aimAngleRef.current = aimAngle;
  }, [aimAngle]);

  const [pullRatio, setPullRatio] = useState(0);
  const [isSimulating, setIsSimulating] = useState(false);
  const [paused, setPaused] = useState(false);

  const [turn, setTurn] = useState('P1');
  const [groups, setGroups] = useState({ P1: null, P2: null });
  const [isBreak, setIsBreak] = useState(true);
  const [ballInHand, setBallInHand] = useState(true);
  const [banner, setBanner] = useState('');
  const [gameOver, setGameOver] = useState(null);

  const [handoffDelay, setHandoffDelay] = useState(false);
  const handoffTimerRef = useRef(null);

  const [rackMovingBalls, setRackMovingBalls] = useState({});
  const rackAnimRafsRef = useRef({});

  const [aiAiming, setAiAiming] = useState(false);
  const aiAnimRef = useRef(null);

  const turnEventsRef = useRef({
    firstHitId: null,
    pocketedIds: [],
    pocketDrops: [],
    railHit: false,
  });
  const rafRef = useRef(null);

  const isAITurn = config.mode === 'AI' && turn === 'P2' && !gameOver;
  const canInteract = !isSimulating && !paused && !isAITurn && !gameOver && !handoffDelay;
  const showAimGuide = canInteract || (isAITurn && aiAiming);

  const canInteractRef = useRef(canInteract);
  useEffect(() => {
    canInteractRef.current = canInteract;
  }, [canInteract]);

  const cancelRackAnimations = useCallback(() => {
    Object.values(rackAnimRafsRef.current).forEach((id) => {
      if (id) cancelAnimationFrame(id);
    });
    rackAnimRafsRef.current = {};
  }, []);

  const syncBallsRender = useCallback(() => {
    ballsSV.value = packBalls(ballsRef.current);
    setBalls(ballsRef.current.map((b) => ({ ...b })));
  }, [ballsSV]);

  const handleMoveCueBall = useCallback(
    (x, y) => {
      const cue = ballsRef.current.find((b) => b.id === 0);
      if (cue) {
        cue.x = x;
        cue.y = y;
        syncBallsRender();
      }
    },
    [syncBallsRender]
  );

  const handleMoveCueBallUser = useCallback(
    (x, y) => {
      if (!canInteractRef.current) return;
      handleMoveCueBall(x, y);
    },
    [handleMoveCueBall]
  );

  const handleChangeAim = useCallback((nextAngle) => {
    if (!canInteractRef.current) return;
    aimAngleRef.current = nextAngle;
    setAimAngle(nextAngle);
  }, []);

  const startRackEntryAnimation = useCallback(
    (ballId, pocketX) => {
      if (rackAnimRafsRef.current[ballId]) {
        cancelAnimationFrame(rackAnimRafsRef.current[ballId]);
      }

      const startTx = pocketX < TABLE.WIDTH / 2 ? -30 : -18;
      const startTy = -Math.max(90, tableH * 0.56);

      setRackMovingBalls((prev) => ({
        ...prev,
        [ballId]: { tx: startTx, ty: startTy, scale: 0.72, opacity: 0.6 },
      }));

      const A_DURATION = 260;
      const B_DURATION = 420;
      const C_DURATION = 140;
      const total = A_DURATION + B_DURATION + C_DURATION;
      const startTime = Date.now();

      const tick = () => {
        const elapsed = Date.now() - startTime;
        let tx, ty, sc, op;

        if (elapsed < A_DURATION) {
          const t = elapsed / A_DURATION;
          const ease = 1 - Math.pow(1 - t, 2);
          tx = startTx * (1 - ease);
          ty = startTy;
          sc = 0.72 + 0.28 * ease;
          op = 0.6 + 0.4 * ease;
        } else if (elapsed < A_DURATION + B_DURATION) {
          const t = (elapsed - A_DURATION) / B_DURATION;
          const ease = t * t * (3 - 2 * t);
          tx = 0;
          ty = startTy * (1 - ease);
          sc = 1;
          op = 1;
        } else if (elapsed < total) {
          const t = (elapsed - A_DURATION - B_DURATION) / C_DURATION;
          tx = 0;
          ty = 0;
          sc = 1 + 0.08 * Math.sin(t * Math.PI) * (1 - t);
          op = 1;
        } else {
          delete rackAnimRafsRef.current[ballId];
          setRackMovingBalls((prev) => {
            if (!prev[ballId]) return prev;
            const next = { ...prev };
            delete next[ballId];
            return next;
          });
          return;
        }

        setRackMovingBalls((prev) =>
          !prev[ballId] && elapsed >= total
            ? prev
            : { ...prev, [ballId]: { tx, ty, scale: sc, opacity: op } }
        );
        rackAnimRafsRef.current[ballId] = requestAnimationFrame(tick);
      };

      rackAnimRafsRef.current[ballId] = requestAnimationFrame(tick);
    },
    [tableH]
  );

  const handleTurnFinished = useCallback(() => {
    const events = turnEventsRef.current;
    const pocketedObjects = events.pocketedIds.filter((id) => id !== 0);

    for (const drop of events.pocketDrops) {
      if (drop.id !== 0) startRackEntryAnimation(drop.id, drop.pocketX);
    }

    dropsRef.current = createEmptyDrops(ballsRef.current.length);
    pocketDropsSV.value = dropsRef.current.map((d) => ({ ...d }));

    const cue = ballsRef.current.find((b) => b.id === 0);
    if (cue && cue.pocketed) {
      playGameSound('foul', settings.sounds);
      const safe = findSafeCueBallSpot(ballsRef.current);
      cue.pocketed = false;
      cue.x = safe.x;
      cue.y = safe.y;
      cue.vx = 0;
      cue.vy = 0;
    }

    if (config.mode === 'PRACTICE') {
      const remaining = ballsRef.current.filter((b) => b.id !== 0 && !b.pocketed).length;
      if (remaining === 0) {
        playGameSound('win', settings.sounds);
        setGameOver({
          winner: 'P1',
          reason: 'Table Cleared in Practice!',
          coinsEarned: 15,
          xpEarned: 35,
          ballsPocketed: pocketedObjects.length,
        });
        onMatchComplete({
          won: true,
          coins: 15,
          xp: 35,
          ballsPocketed: pocketedObjects.length,
        });
      } else {
        setIsBreak(false);
        setBallInHand(events.pocketedIds.includes(0));
        setBanner(events.pocketedIds.includes(0) ? 'Scratch — drag cue ball' : '');
      }
      syncBallsRender();
      return;
    }

    const result = evaluate8BallTurn({
      balls: ballsRef.current,
      currentTurn: turn,
      groups,
      isBreak,
      turnEvents: events,
    });

    setIsBreak(false);
    setGroups(result.groups);
    syncBallsRender();

    if (result.status === 'GAME_OVER') {
      const playerWon = result.winner === 'P1';
      playGameSound(playerWon ? 'win' : 'foul', settings.sounds);
      const coinsEarned = config.mode === 'AI' && playerWon ? 50 : 10;
      const xpEarned = playerWon ? 100 : 25;
      setGameOver({ winner: result.winner, reason: result.reason, coinsEarned, xpEarned });
      onMatchComplete({
        won: playerWon,
        coins: coinsEarned,
        xp: xpEarned,
        ballsPocketed: pocketedObjects.length,
      });
      return;
    }

    if (result.ballInHand) playGameSound('foul', settings.sounds);

    const switchingPlayer = result.nextTurn !== turn;
    setTurn(result.nextTurn);
    setBallInHand(result.ballInHand);
    setBanner(result.banner || '');

    if (switchingPlayer && !(config.mode === 'AI' && result.nextTurn === 'P2')) {
      setHandoffDelay(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = setTimeout(() => {
        setHandoffDelay(false);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }, 2000);
    }
  }, [
    config.mode,
    groups,
    isBreak,
    onMatchComplete,
    pocketDropsSV,
    settings.sounds,
    startRackEntryAnimation,
    syncBallsRender,
    turn,
  ]);

  const executeShot = useCallback(
    (angle, power) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      playGameSound('strike', settings.sounds);
      turnEventsRef.current = {
        firstHitId: null,
        pocketedIds: [],
        pocketDrops: [],
        railHit: false,
      };
      setBallInHand(false);
      setBanner('');
      setIsSimulating(true);

      const bonus = turn === 'P1' ? equippedCue.powerBonus : 1.0;
      shootCueBall(ballsRef.current, angle, power, bonus);

      let lastTime = performance.now();
      const loop = (now) => {
        const dtMs = now - lastTime;
        lastTime = now;
        const timeScale = Math.min(2.0, Math.max(0.25, dtMs / 16.667));

        turnEventsRef.current.frameBallHit = false;
        turnEventsRef.current.frameRailHit = false;
        turnEventsRef.current.framePocketed = false;
        turnEventsRef.current.pocketDrops = [];

        const moving = stepPhysics(ballsRef.current, turnEventsRef.current, timeScale);

        if (turnEventsRef.current.pocketDrops.length > 0) {
          for (const drop of turnEventsRef.current.pocketDrops) {
            const idx = ballsRef.current.findIndex((b) => b.id === drop.id);
            if (idx !== -1) {
              dropsRef.current[idx] = {
                active: true,
                startX: drop.startX,
                startY: drop.startY,
                pocketX: drop.pocketX,
                pocketY: drop.pocketY,
                progress: 0,
              };
            }
          }
          setBalls(ballsRef.current.map((b) => ({ ...b })));
        }

        let anyDropping = false;
        for (let i = 0; i < dropsRef.current.length; i++) {
          const d = dropsRef.current[i];
          if (d.active) {
            d.progress += 0.075 * timeScale;
            const ball = ballsRef.current[i];
            if (ball) {
              rollBall3D(
                ball,
                (d.pocketX - d.startX) * 0.09 * timeScale,
                (d.pocketY - d.startY) * 0.09 * timeScale
              );
            }
            if (d.progress >= 1) {
              d.active = false;
              d.progress = 1;
            } else {
              anyDropping = true;
            }
          }
        }

        if (turnEventsRef.current.framePocketed) playGameSound('pocket', settings.sounds);
        else if (turnEventsRef.current.frameBallHit) playGameSound('collide', settings.sounds);
        else if (turnEventsRef.current.frameRailHit) playGameSound('rail', settings.sounds);

        ballsSV.value = packBalls(ballsRef.current);
        pocketDropsSV.value = dropsRef.current.map((d) => ({ ...d }));

        if (moving || anyDropping) {
          rafRef.current = requestAnimationFrame(loop);
        } else {
          setIsSimulating(false);
          handleTurnFinished();
        }
      };

      rafRef.current = requestAnimationFrame(loop);
    },
    [ballsSV, equippedCue.powerBonus, handleTurnFinished, pocketDropsSV, settings.sounds, turn]
  );

  const handlePullChange = useCallback((ratio) => {
    if (!canInteractRef.current) return;
    setPullRatio(ratio);
  }, []);

  const handleReleaseShot = useCallback(
    (power) => {
      if (!canInteractRef.current) return;
      executeShot(aimAngleRef.current, power);
    },
    [executeShot]
  );

  const handleTapShoot = useCallback(
    (angle) => {
      if (!canInteractRef.current) return;
      executeShot(angle, 0.75);
    },
    [executeShot]
  );

  useEffect(() => {
    if (!isAITurn || isSimulating || paused || handoffDelay) return;

    let cancelled = false;
    const timers = [];
    const clearAll = () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
      if (aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);
    };

    timers.push(
      setTimeout(() => {
        if (cancelled) return;

        if (ballInHand) {
          const safe = findSafeCueBallSpot(ballsRef.current);
          handleMoveCueBall(safe.x, safe.y);
        }

        const aiGroup =
          groups.P2 && getRemainingCount(ballsRef.current, groups.P2) === 0 ? 'EIGHT' : groups.P2;
        const shot = computeAIShot(ballsRef.current, aiGroup, config.difficulty);

        const cue = ballsRef.current.find((b) => b.id === 0);
        let roughAngle = shot.angle;
        if (cue) {
          const dx = Math.cos(shot.angle);
          const dy = Math.sin(shot.angle);
          let targetBall = null;
          let bestT = Infinity;
          for (const b of ballsRef.current) {
            if (b.id === 0 || b.pocketed) continue;
            const fx = cue.x - b.x;
            const fy = cue.y - b.y;
            const proj = fx * dx + fy * dy;
            const c = fx * fx + fy * fy - (TABLE.BALL_RADIUS * 2.2) ** 2;
            if (c > 0 && proj > 0) continue;
            const disc = proj * proj - c;
            if (disc < 0) continue;
            const t = -proj - Math.sqrt(disc);
            if (t >= 0 && t < bestT) {
              bestT = t;
              targetBall = b;
            }
          }
          if (targetBall) roughAngle = Math.atan2(targetBall.y - cue.y, targetBall.x - cue.x);
        }

        aimAngleRef.current = roughAngle;
        setAimAngle(roughAngle);
        setAiAiming(true);
        Haptics.selectionAsync().catch(() => {});

        let delta = shot.angle - roughAngle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;

        const ALIGN_DURATION = 420;
        const alignStart = Date.now();
        const alignTick = () => {
          if (cancelled) return;
          const t = Math.min(1, (Date.now() - alignStart) / ALIGN_DURATION);
          const ease = 1 - Math.pow(1 - t, 3);
          const cur = roughAngle + delta * ease;
          aimAngleRef.current = cur;
          setAimAngle(cur);

          if (t < 1) {
            aiAnimRef.current = requestAnimationFrame(alignTick);
          } else {
            aimAngleRef.current = shot.angle;
            setAimAngle(shot.angle);
            Haptics.selectionAsync().catch(() => {});

            const PULL_DURATION = 520;
            const pullStart = Date.now();
            let lastPullStep = 0;
            const pullTick = () => {
              if (cancelled) return;
              const pt = Math.min(1, (Date.now() - pullStart) / PULL_DURATION);
              const ease = 1 - Math.pow(1 - pt, 2);
              const curPower = shot.power * ease;
              setPullRatio(curPower);

              const step = Math.floor(curPower * 4);
              if (step !== lastPullStep) {
                lastPullStep = step;
                Haptics.selectionAsync().catch(() => {});
              }

              if (pt < 1) {
                aiAnimRef.current = requestAnimationFrame(pullTick);
              } else {
                setPullRatio(shot.power);
                timers.push(
                  setTimeout(() => {
                    if (cancelled) return;
                    setPullRatio(0);
                    setAiAiming(false);
                    executeShot(shot.angle, shot.power);
                  }, 180)
                );
              }
            };
            aiAnimRef.current = requestAnimationFrame(pullTick);
          }
        };
        aiAnimRef.current = requestAnimationFrame(alignTick);
      }, 380)
    );

    return clearAll;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAITurn, isSimulating, paused, handoffDelay, ballInHand, groups, config.difficulty]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current);
      if (aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);
      cancelRackAnimations();
    };
  }, [cancelRackAnimations]);

  const handleRestart = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current);
    if (aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);
    cancelRackAnimations();

    const fresh = createInitialRack();
    ballsRef.current = fresh;
    ballsSV.value = packBalls(fresh);
    dropsRef.current = createEmptyDrops(fresh.length);
    pocketDropsSV.value = createEmptyDrops(fresh.length);
    setBalls(fresh);
    aimAngleRef.current = 0;
    setAimAngle(0);
    setPullRatio(0);
    setIsSimulating(false);
    setPaused(false);
    setHandoffDelay(false);
    setAiAiming(false);
    setRackMovingBalls({});
    setTurn('P1');
    setGroups({ P1: null, P2: null });
    setIsBreak(true);
    setBallInHand(true);
    setGameOver(null);
    setBanner('');
  };

  const p2Label = config.mode === 'AI' ? `AI (${config.difficulty})` : 'Player Two';
  const playerLevel = Math.max(1, Math.floor((profile.xp || 0) / 250) + 1);
  const practiceRemaining = balls.filter((b) => b.id !== 0 && !b.pocketed).length;
  const activeToast = handoffDelay
    ? 'Passing cue...'
    : banner;

  return (
    <View style={styles.container}>
      <StatusBar hidden />

      {/* Top HUD matching reference layout */}
      <View style={styles.topHud}>
        <View style={styles.leftCornerSlot}>
          <TouchableOpacity style={styles.greenMenuBtn} onPress={() => setPaused(true)}>
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
          </TouchableOpacity>
        </View>

        <View style={styles.centerHudCluster}>
          <View style={styles.p1Section}>
            <PlayerHeaderGroup
              name="Player One"
              level={playerLevel}
              group={groups.P1}
              balls={balls}
              isActive={turn === 'P1'}
              align="left"
            />
          </View>

          <View
            style={[
              styles.avatarBox,
              turn === 'P1' ? styles.avatarActiveFrame : styles.avatarIdleFrame,
            ]}
          >
            <Ionicons name="person" size={26} color="#38BDF8" />
            <View style={styles.avatarQBadge}>
              <Text style={styles.avatarQText}>?</Text>
            </View>
          </View>

          <View style={styles.centerEmblem}>
            <View style={[styles.emblemBall, { backgroundColor: '#FACC15', left: 8, top: 6 }]} />
            <View style={[styles.emblemBall, { backgroundColor: '#DC2626', right: 6, top: 10 }]} />
            <View style={[styles.emblemBall, { backgroundColor: '#16A34A', left: 6, bottom: 6 }]} />
          </View>

          {config.mode !== 'PRACTICE' && (
            <View
              style={[
                styles.avatarBox,
                turn === 'P2' ? styles.avatarActiveFrame : styles.avatarIdleFrame,
              ]}
            >
              <Ionicons name="person" size={26} color="#38BDF8" />
              <View style={styles.avatarQBadge}>
                <Text style={styles.avatarQText}>?</Text>
              </View>
            </View>
          )}

          {config.mode !== 'PRACTICE' ? (
            <View style={styles.p2Section}>
              <PlayerHeaderGroup
                name={p2Label}
                level={
                  config.mode === 'AI'
                    ? config.difficulty === 'MASTER'
                      ? 5
                      : config.difficulty === 'PRO'
                      ? 3
                      : 1
                    : 1
                }
                group={groups.P2}
                balls={balls}
                isActive={turn === 'P2'}
                align="right"
              />
            </View>
          ) : (
            <View style={styles.practiceBadge}>
              <Text style={styles.practiceTitle}>PRACTICE</Text>
              <Text style={styles.practiceSub}>{practiceRemaining} LEFT</Text>
            </View>
          )}
        </View>

        <View style={styles.rightCornerSlot} />
      </View>

      {/* Top-right floating 3D cue ball & blue cue/settings controls */}
      <View style={styles.topRightFloating}>
        <View style={styles.cueBallBtn}>
          <View style={styles.cueBallInner}>
            <View style={styles.cueBallRedDot} />
          </View>
        </View>
        <TouchableOpacity style={styles.blueCueBtn} onPress={() => setPaused(true)}>
          <Ionicons name="options" size={16} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Main arena: left metallic cue puller + centered table + attached right return tube */}
      <View style={styles.mainRow}>
        <View style={styles.leftPullerArea} pointerEvents={canInteract ? 'auto' : 'none'}>
          <PowerPuller
            disabled={!canInteract && !aiAiming}
            pullRatio={pullRatio}
            onPullChange={handlePullChange}
            onReleaseShot={handleReleaseShot}
            height={Math.min(248, tableH * 0.8)}
          />
        </View>

        <View style={styles.tableCluster}>
          <View style={{ zIndex: 2, width: tableW, height: tableH }}>
            <PoolTable
              balls={balls}
              ballsSV={ballsSV}
              pocketDropsSV={pocketDropsSV}
              aimAngle={aimAngle}
              onChangeAim={handleChangeAim}
              pullRatio={pullRatio}
              cueStick={equippedCue}
              canInteract={showAimGuide}
              ballInHand={ballInHand && canInteract}
              isBreak={isBreak}
              activeGroup={turn === 'P1' ? groups.P1 : groups.P2}
              tapToShoot={settings.tapToShoot}
              onTapShoot={handleTapShoot}
              onMoveCueBall={handleMoveCueBallUser}
              scale={scale}
            />
          </View>

          <CurvedBallReturnRack
            balls={balls}
            height={tableH}
            rackMovingBalls={rackMovingBalls}
          />
        </View>
      </View>

      {/* Subtle transient status pill (shown only on foul / handoff) */}
      {Boolean(activeToast) && (
        <View style={styles.toastWrap} pointerEvents="none">
          <Text style={[styles.toastText, handoffDelay && { color: '#FACC15' }]} numberOfLines={1}>
            {activeToast}
          </Text>
        </View>
      )}

      {settings.aimingWheel && (
        <View style={styles.aimWheelOverlay}>
          <AimWheel aimAngle={aimAngle} onChangeAim={handleChangeAim} disabled={!canInteract} />
        </View>
      )}

      <Modal visible={paused || Boolean(gameOver)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {gameOver ? (
              <>
                <Text style={styles.modalTitle}>
                  {gameOver.winner === 'P1' ? 'You Win!' : 'Game Over'}
                </Text>
                <Text style={styles.modalReason}>{gameOver.reason}</Text>
                <View style={styles.rewardRow}>
                  <Text style={styles.rewardText}>+{gameOver.coinsEarned} Coins</Text>
                  <Text style={styles.rewardText}>+{gameOver.xpEarned} XP</Text>
                </View>
                <TouchableOpacity style={styles.primaryBtn} onPress={handleRestart}>
                  <Text style={styles.primaryBtnText}>Play Again</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={onExit}>
                  <Text style={styles.secondaryBtnText}>Exit</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>Paused</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={() => setPaused(false)}>
                  <Text style={styles.primaryBtnText}>Resume</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={handleRestart}>
                  <Text style={styles.secondaryBtnText}>Restart</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={onExit}>
                  <Text style={styles.secondaryBtnText}>Exit</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#131E30' },

  topHud: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  leftCornerSlot: { width: 52, alignItems: 'flex-start', justifyContent: 'center' },
  rightCornerSlot: { width: 52 },

  greenMenuBtn: {
    width: 36,
    height: 36,
    borderRadius: 7,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderBottomWidth: 3.5,
    borderBottomColor: '#15803D',
    gap: 3,
  },
  menuBar: { width: 17, height: 3, borderRadius: 1.5, backgroundColor: '#FFFFFF' },

  centerHudCluster: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  p1Section: { flex: 1, maxWidth: 185, alignItems: 'flex-end' },
  p2Section: { flex: 1, maxWidth: 185, alignItems: 'flex-start' },

  playerGroup: { width: '100%', alignItems: 'flex-end', gap: 4 },
  nameplateRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  starBadge: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  starNum: {
    position: 'absolute',
    color: '#0F172A',
    fontSize: 8.5,
    fontWeight: '900',
    top: 5,
  },
  nameBar: {
    flex: 1,
    height: 18,
    borderRadius: 4,
    backgroundColor: 'rgba(8, 14, 24, 0.72)',
    justifyContent: 'center',
  },
  playerNameText: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '800' },
  playerNameInactive: { color: '#64748B' },

  socketsRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  socketCircle: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: '#0A1220',
    borderWidth: 1.2,
    borderColor: '#3B4D66',
    alignItems: 'center',
    justifyContent: 'center',
  },
  socketDarkHole: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#04070D' },
  miniBall: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },

  avatarBox: {
    width: 42,
    height: 42,
    borderRadius: 6,
    backgroundColor: '#0C4A6E',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarActiveFrame: {
    borderWidth: 2.5,
    borderColor: '#22C55E',
    shadowColor: '#22C55E',
    shadowOpacity: 0.55,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  avatarIdleFrame: {
    borderWidth: 2,
    borderColor: '#38BDF8',
  },
  avatarQBadge: {
    position: 'absolute',
    bottom: 2,
    alignSelf: 'center',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FACC15',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.8,
    borderColor: '#713F12',
  },
  avatarQText: { color: '#0F172A', fontSize: 7.5, fontWeight: '900' },

  centerEmblem: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    borderWidth: 1.5,
    borderColor: '#475569',
    position: 'relative',
  },
  emblemBall: {
    position: 'absolute',
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },

  practiceBadge: { flex: 1, maxWidth: 185, alignItems: 'center', justifyContent: 'center' },
  practiceTitle: { color: COLORS.neonGreen, fontSize: 11, fontWeight: '900' },
  practiceSub: { color: COLORS.textSecondary, fontSize: 9, fontWeight: '700' },

  topRightFloating: {
    position: 'absolute',
    top: 8,
    right: 12,
    alignItems: 'center',
    gap: 6,
    zIndex: 10,
  },
  cueBallBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#CBD5E1',
    borderWidth: 1.5,
    borderColor: '#64748B',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  cueBallInner: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cueBallRedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#991B1B',
  },
  blueCueBtn: {
    width: 36,
    height: 26,
    borderRadius: 5,
    backgroundColor: '#1D4ED8',
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    borderBottomWidth: 3,
    borderBottomColor: '#1E3A8A',
    alignItems: 'center',
    justifyContent: 'center',
  },

  mainRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 6,
  },
  leftPullerArea: {
    position: 'absolute',
    left: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  tableCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  rackContainer: {
    width: 44,
    marginLeft: -4, // Tucks pipe flange neatly behind the right mahogany rail
    zIndex: 1,
  },
  rackAssembly: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  rackElbowOuter: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 44,
    height: 36,
    borderTopRightRadius: 22,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderColor: '#94A3B8',
    backgroundColor: '#1B2432',
    overflow: 'hidden',
  },
  rackElbowRib1: {
    flex: 1,
    marginTop: 4,
    marginRight: 4,
    borderTopRightRadius: 17,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: '#64748B',
  },
  rackElbowRib2: {
    flex: 1,
    marginTop: 4,
    marginRight: 4,
    borderTopRightRadius: 13,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: '#475569',
  },
  rackElbowInner: {
    flex: 1,
    marginTop: 4,
    marginRight: 4,
    borderTopRightRadius: 9,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: '#94A3B8',
  },
  rackShaftWrap: {
    position: 'absolute',
    top: 24,
    bottom: 0,
    right: 0,
    width: 24,
  },
  rackShaft: {
    flex: 1,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    borderLeftWidth: 2.2,
    borderRightWidth: 2.2,
    borderBottomWidth: 2.5,
    borderColor: '#94A3B8',
    backgroundColor: '#151E2C',
    paddingBottom: 5,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  rackRung: {
    position: 'absolute',
    left: 1,
    right: 1,
    height: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
  },
  rackSlotsStack: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
    zIndex: 2,
  },
  rackSlot: { alignItems: 'center', justifyContent: 'center' },

  toastWrap: {
    position: 'absolute',
    bottom: 6,
    alignSelf: 'center',
    backgroundColor: 'rgba(8, 14, 24, 0.82)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 3,
    zIndex: 12,
  },
  toastText: { color: '#E2E8F0', fontSize: 10.5, fontWeight: '800' },

  aimWheelOverlay: { position: 'absolute', bottom: 6, left: '34%', right: 44 },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  modalTitle: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '900' },
  modalReason: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center' },
  rewardRow: { flexDirection: 'row', gap: 16, marginVertical: 4 },
  rewardText: { color: COLORS.goldLight, fontSize: 13, fontWeight: '800' },
  primaryBtn: {
    width: '100%',
    backgroundColor: COLORS.neonGreen,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#0F172A', fontSize: 15, fontWeight: '900' },
  secondaryBtn: {
    width: '100%',
    backgroundColor: COLORS.cardElevated,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryBtnText: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '800' },
});