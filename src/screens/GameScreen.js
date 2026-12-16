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
    id: b.id, x: b.x, y: b.y, pocketed: b.pocketed,
    ux: b.u ? b.u.x : 0, uy: b.u ? b.u.y : 1, uz: b.u ? b.u.z : 0,
    vx: b.v ? b.v.x : 0, vy: b.v ? b.v.y : 0, vz: b.v ? b.v.z : 1,
  }));
}

function createEmptyDrops(count) {
  return Array.from({ length: count }, () => ({
    active: false, startX: 0, startY: 0, pocketX: 0, pocketY: 0, progress: 0,
  }));
}

function MiniBallIcon({ id, dimmed = false, size = 14 }) {
  const isStripe = id >= 9 && id <= 15;
  const color = BALL_COLORS[id] || '#FFFFFF';
  return (
    <View style={[styles.miniBall, {
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: isStripe ? '#F8FAFC' : color,
      opacity: dimmed ? 0.35 : 1,
    }]}>
      {isStripe && <View style={{ position: 'absolute', left: 0, right: 0, height: size * 0.56, backgroundColor: color }} />}
      <View style={{
        width: size * 0.54, height: size * 0.54, borderRadius: (size * 0.54) / 2,
        backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
      }}>
        <Text style={{ fontSize: size * 0.42, fontWeight: '900', color: '#0F172A', lineHeight: size * 0.48 }}>
          {id}
        </Text>
      </View>
    </View>
  );
}

function PlayerHeaderGroup({ name, level = 1, group, balls, isActive, align = 'left' }) {
  const isRight = align === 'right';
  const groupIds =
    group === 'SOLIDS' ? [1, 2, 3, 4, 5, 6, 7]
    : group === 'STRIPES' ? [15, 14, 13, 12, 11, 10, 9]
    : [1, 2, 3, 4, 5, 6, 7];

  const remainingIds = groupIds.filter((id) => {
    const b = balls.find((item) => item.id === id);
    return b && !b.pocketed;
  });
  const eightBall = balls.find((item) => item.id === 8);
  const showEightTarget = group && remainingIds.length === 0 && eightBall && !eightBall.pocketed;

  const slots = Array.from({ length: 7 }, (_, idx) => {
    if (showEightTarget) return idx === 0 ? { id: 8, potted: false } : null;
    const id = groupIds[idx];
    if (!id) return null;
    const b = balls.find((item) => item.id === id);
    return { id, potted: Boolean(b && b.pocketed) };
  });

  return (
    <View style={[styles.playerGroup, isRight && { alignItems: 'flex-end' }]}>
      <View style={[styles.nameplate, isRight && { flexDirection: 'row-reverse' }, isActive && styles.nameplateActive]}>
        <View style={styles.starWrap}>
          <Ionicons name="star" size={11} color="#FACC15" />
          <Text style={styles.starNum}>{level}</Text>
        </View>
        <Text style={[styles.playerNameText, !isActive && { color: COLORS.textSecondary }]} numberOfLines={1}>
          {name}
        </Text>
      </View>
      <View style={[styles.socketsRow, isRight && { flexDirection: 'row-reverse' }]}>
        {slots.map((slot, idx) => (
          <View key={idx} style={styles.socketCircle}>
            {slot && slot.potted ? <MiniBallIcon id={slot.id} size={13} /> : <View style={styles.socketDarkHole} />}
          </View>
        ))}
      </View>
    </View>
  );
}

function LongBallReturnRack({ balls, height, rackMovingBalls }) {
  const potted = balls.filter((b) => b.id !== 0 && b.pocketed);
  const ordered = [...potted].slice(0, 15);
  const slotSize = Math.max(13, Math.min(18, (height - 24) / 15));

  return (
    <View style={[styles.rackWrap, { height }]}>
      <View style={styles.rackPipe}>
        <View style={styles.rackSlotsStack}>
          {ordered.map((b) => {
            const moving = rackMovingBalls[b.id];
            const tx = moving ? moving.tx : 0;
            const ty = moving ? moving.ty : 0;
            const scale = moving ? moving.scale : 1;
            const opacity = moving ? moving.opacity : 1;
            return (
              <View key={b.id} style={[styles.rackSlot, { width: slotSize + 2, height: slotSize + 2 }]}>
                <View style={{ transform: [{ translateX: tx }, { translateY: ty }, { scale }], opacity }}>
                  <MiniBallIcon id={b.id} size={slotSize} />
                </View>
              </View>
            );
          })}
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
      try { NavigationBar = require('expo-navigation-bar'); } catch { NavigationBar = null; }
      const navMod = NavigationBar?.default || NavigationBar;
      if (navMod) {
        if (typeof navMod.setBehaviorAsync === 'function') navMod.setBehaviorAsync('overlay-swipe').catch(() => {});
        if (typeof navMod.setBackgroundColorAsync === 'function') navMod.setBackgroundColorAsync('#0B1422').catch(() => {});
      }
    }
    return () => { RNStatusBar.setHidden(false, 'fade'); };
  }, []);

  const TOP_HUD_H = 52;
  const LEFT_PULLER_W = 30;
  const LEFT_PULLER_GAP = 8;
  const LEFT_BANNER_W = 26;
  const RIGHT_RACK_W = 26;
  const RACK_GAP = 8;
  const BOTTOM_PAD = 4;   // ← reduced from 10

  const availW = screenW - LEFT_PULLER_W - LEFT_PULLER_GAP - LEFT_BANNER_W - RIGHT_RACK_W - RACK_GAP - 8;
  const availH = screenH - TOP_HUD_H - BOTTOM_PAD - 4;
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
  useEffect(() => { aimAngleRef.current = aimAngle; }, [aimAngle]);

  const [pullRatio, setPullRatio] = useState(0);
  const [isSimulating, setIsSimulating] = useState(false);
  const [paused, setPaused] = useState(false);

  const [turn, setTurn] = useState('P1');
  const [groups, setGroups] = useState({ P1: null, P2: null });
  const [isBreak, setIsBreak] = useState(true);
  const [ballInHand, setBallInHand] = useState(true);
  const [banner, setBanner] = useState('Drag cue ball behind line or aim & shoot!');
  const [gameOver, setGameOver] = useState(null);

  const [handoffDelay, setHandoffDelay] = useState(false);
  const handoffTimerRef = useRef(null);

  const [rackMovingBalls, setRackMovingBalls] = useState({});

  const [aiAiming, setAiAiming] = useState(false);
  const aiAnimRef = useRef(null);

  const turnEventsRef = useRef({ firstHitId: null, pocketedIds: [], pocketDrops: [], railHit: false });
  const rafRef = useRef(null);

  const isAITurn = config.mode === 'AI' && turn === 'P2' && !gameOver;
  const canInteract = !isSimulating && !paused && !isAITurn && !gameOver && !handoffDelay;
  const showAimGuide = canInteract || (isAITurn && aiAiming);

  const syncBallsRender = useCallback(() => {
    ballsSV.value = packBalls(ballsRef.current);
    setBalls(ballsRef.current.map((b) => ({ ...b })));
  }, [ballsSV]);

  const handleMoveCueBall = useCallback((x, y) => {
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (cue) { cue.x = x; cue.y = y; syncBallsRender(); }
  }, [syncBallsRender]);

  const startRackEntryAnimation = useCallback((ballId, pocketX, pocketY) => {
    const enterFromLeft = pocketX < TABLE.WIDTH / 2;
    const enterStartTx = enterFromLeft ? -(tableW * 0.55) : tableW * 0.55;
    const enterStartTy = tableH * 0.42;
    setRackMovingBalls((prev) => ({ ...prev, [ballId]: { tx: enterStartTx, ty: enterStartTy, scale: 0.7, opacity: 0.5 } }));

    const A_DURATION = 380, B_DURATION = 360, C_DURATION = 140;
    const total = A_DURATION + B_DURATION + C_DURATION;
    const startTime = Date.now();

    const tick = () => {
      const elapsed = Date.now() - startTime;
      let tx, ty, sc, op;
      if (elapsed < A_DURATION) {
        const t = elapsed / A_DURATION, ease = 1 - Math.pow(1 - t, 2);
        tx = enterStartTx * (1 - ease); ty = enterStartTy * (1 - ease * 0.15);
        sc = 0.7 + 0.25 * ease; op = 0.5 + 0.5 * ease;
      } else if (elapsed < A_DURATION + B_DURATION) {
        const t = (elapsed - A_DURATION) / B_DURATION, ease = 1 - Math.pow(1 - t, 3);
        tx = 0; ty = enterStartTy * 0.85 * (1 - ease); sc = 0.95 + 0.05 * ease; op = 1;
      } else if (elapsed < total) {
        const t = (elapsed - A_DURATION - B_DURATION) / C_DURATION;
        tx = 0; ty = 0; sc = 1 + 0.08 * Math.sin(t * Math.PI) * (1 - t); op = 1;
      } else {
        setRackMovingBalls((prev) => { if (!prev[ballId]) return prev; const next = { ...prev }; delete next[ballId]; return next; });
        return;
      }
      setRackMovingBalls((prev) => (!prev[ballId] && elapsed >= total) ? prev : { ...prev, [ballId]: { tx, ty, scale: sc, opacity: op } });
      if (elapsed < total) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [tableW, tableH]);

  const handleTurnFinished = useCallback(() => {
    const events = turnEventsRef.current;
    const pocketedObjects = events.pocketedIds.filter((id) => id !== 0);

    for (const drop of events.pocketDrops) {
      if (drop.id !== 0) startRackEntryAnimation(drop.id, drop.pocketX, drop.pocketY);
    }

    dropsRef.current = createEmptyDrops(ballsRef.current.length);
    pocketDropsSV.value = dropsRef.current.map((d) => ({ ...d }));

    const cue = ballsRef.current.find((b) => b.id === 0);
    if (cue && cue.pocketed) {
      playGameSound('foul', settings.sounds);
      const safe = findSafeCueBallSpot(ballsRef.current);
      cue.pocketed = false; cue.x = safe.x; cue.y = safe.y; cue.vx = 0; cue.vy = 0;
    }

    if (config.mode === 'PRACTICE') {
      const remaining = ballsRef.current.filter((b) => b.id !== 0 && !b.pocketed).length;
      if (remaining === 0) {
        playGameSound('win', settings.sounds);
        setGameOver({ winner: 'P1', reason: 'Table Cleared in Practice!', coinsEarned: 15, xpEarned: 35, ballsPocketed: pocketedObjects.length });
        onMatchComplete({ won: true, coins: 15, xp: 35, ballsPocketed: pocketedObjects.length });
      } else {
        setIsBreak(false);
        setBallInHand(events.pocketedIds.includes(0));
        setBanner(events.pocketedIds.includes(0) ? 'Scratch! Drag cue ball to reposition.' : `${remaining} balls remaining`);
      }
      syncBallsRender();
      return;
    }

    const result = evaluate8BallTurn({ balls: ballsRef.current, currentTurn: turn, groups, isBreak, turnEvents: events });

    setIsBreak(false); setGroups(result.groups); syncBallsRender();

    if (result.status === 'GAME_OVER') {
      const playerWon = result.winner === 'P1';
      playGameSound(playerWon ? 'win' : 'foul', settings.sounds);
      const coinsEarned = config.mode === 'AI' && playerWon ? 50 : 10;
      const xpEarned = playerWon ? 100 : 25;
      setGameOver({ winner: result.winner, reason: result.reason, coinsEarned, xpEarned });
      onMatchComplete({ won: playerWon, coins: coinsEarned, xp: xpEarned, ballsPocketed: pocketedObjects.length });
      return;
    }

    if (result.ballInHand) playGameSound('foul', settings.sounds);

    const switchingPlayer = result.nextTurn !== turn;
    setTurn(result.nextTurn); setBallInHand(result.ballInHand);
    if (result.banner) setBanner(result.banner);
    else setBanner(result.nextTurn === 'P1' ? 'Your turn' : config.mode === 'AI' ? 'AI is lining up a shot...' : 'Player Two turn');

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
  }, [config.mode, groups, isBreak, onMatchComplete, pocketDropsSV, settings.sounds, startRackEntryAnimation, syncBallsRender, turn]);

  const executeShot = useCallback((angle, power) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    playGameSound('strike', settings.sounds);
    turnEventsRef.current = { firstHitId: null, pocketedIds: [], pocketDrops: [], railHit: false };
    setBallInHand(false);
    setIsSimulating(true);

    const bonus = turn === 'P1' ? equippedCue.powerBonus : 1.0;
    shootCueBall(ballsRef.current, angle, power, bonus);

    let lastTime = performance.now();
    const loop = (now) => {
      const dtMs = now - lastTime; lastTime = now;
      const timeScale = Math.min(2.0, Math.max(0.25, dtMs / 16.667));

      turnEventsRef.current.frameBallHit = false;
      turnEventsRef.current.frameRailHit = false;
      turnEventsRef.current.framePocketed = false;
      turnEventsRef.current.pocketDrops = [];

      const moving = stepPhysics(ballsRef.current, turnEventsRef.current, settings.pocketSize, timeScale);

      if (turnEventsRef.current.pocketDrops.length > 0) {
        for (const drop of turnEventsRef.current.pocketDrops) {
          const idx = ballsRef.current.findIndex((b) => b.id === drop.id);
          if (idx !== -1) dropsRef.current[idx] = { active: true, startX: drop.startX, startY: drop.startY, pocketX: drop.pocketX, pocketY: drop.pocketY, progress: 0 };
        }
        setBalls(ballsRef.current.map((b) => ({ ...b })));
      }

      let anyDropping = false;
      for (let i = 0; i < dropsRef.current.length; i++) {
        const d = dropsRef.current[i];
        if (d.active) {
          d.progress += 0.075 * timeScale;
          const ball = ballsRef.current[i];
          if (ball) rollBall3D(ball, (d.pocketX - d.startX) * 0.09 * timeScale, (d.pocketY - d.startY) * 0.09 * timeScale);
          if (d.progress >= 1) { d.active = false; d.progress = 1; }
          else anyDropping = true;
        }
      }

      if (turnEventsRef.current.framePocketed) playGameSound('pocket', settings.sounds);
      else if (turnEventsRef.current.frameBallHit) playGameSound('collide', settings.sounds);
      else if (turnEventsRef.current.frameRailHit) playGameSound('rail', settings.sounds);

      ballsSV.value = packBalls(ballsRef.current);
      pocketDropsSV.value = dropsRef.current.map((d) => ({ ...d }));

      if (moving || anyDropping) rafRef.current = requestAnimationFrame(loop);
      else { setIsSimulating(false); handleTurnFinished(); }
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [ballsSV, equippedCue.powerBonus, handleTurnFinished, pocketDropsSV, settings.pocketSize, settings.sounds, turn]);

  // ========================================================================
  // AI TURN — slightly slower, human-like pacing (~1.5s total)
  //   1) 380ms wait  →  2) snap cue to ball
  //   3) 420ms fine align →  4) 520ms power pull →  5) 180ms beat → fire
  // ========================================================================
  useEffect(() => {
    if (!isAITurn || isSimulating || paused || handoffDelay) return;

    let cancelled = false;
    const timers = [];
    const clearAll = () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
      if (aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);
    };

    timers.push(setTimeout(() => {
      if (cancelled) return;

      if (ballInHand) {
        const safe = findSafeCueBallSpot(ballsRef.current);
        handleMoveCueBall(safe.x, safe.y);
      }

      const aiGroup = groups.P2 && getRemainingCount(ballsRef.current, groups.P2) === 0 ? 'EIGHT' : groups.P2;
      const shot = computeAIShot(ballsRef.current, aiGroup, config.difficulty, settings.pocketSize);

      // Find rough direction toward target ball
      const cue = ballsRef.current.find((b) => b.id === 0);
      let roughAngle = shot.angle;
      if (cue) {
        const dx = Math.cos(shot.angle), dy = Math.sin(shot.angle);
        let targetBall = null, bestT = Infinity;
        for (const b of ballsRef.current) {
          if (b.id === 0 || b.pocketed) continue;
          const fx = cue.x - b.x, fy = cue.y - b.y;
          const proj = fx * dx + fy * dy;
          const c = fx * fx + fy * fy - (TABLE.BALL_RADIUS * 2.2) ** 2;
          if (c > 0 && proj > 0) continue;
          const disc = proj * proj - c;
          if (disc < 0) continue;
          const t = -proj - Math.sqrt(disc);
          if (t >= 0 && t < bestT) { bestT = t; targetBall = b; }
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

        if (t < 1) { aiAnimRef.current = requestAnimationFrame(alignTick); }
        else {
          aimAngleRef.current = shot.angle;
          setAimAngle(shot.angle);
          Haptics.selectionAsync().catch(() => {});

          const PULL_DURATION = 520;
          const pullStart = Date.now();
          let lastPullStep = 0;
          const pullTick = () => {
            if (cancelled) return;
            const t = Math.min(1, (Date.now() - pullStart) / PULL_DURATION);
            const ease = 1 - Math.pow(1 - t, 2);
            const curPower = shot.power * ease;
            setPullRatio(curPower);

            const step = Math.floor(curPower * 4);
            if (step !== lastPullStep) { lastPullStep = step; Haptics.selectionAsync().catch(() => {}); }

            if (t < 1) { aiAnimRef.current = requestAnimationFrame(pullTick); }
            else {
              setPullRatio(shot.power);
              timers.push(setTimeout(() => {
                if (cancelled) return;
                setPullRatio(0);
                setAiAiming(false);
                executeShot(shot.angle, shot.power);
              }, 180));
            }
          };
          aiAnimRef.current = requestAnimationFrame(pullTick);
        }
      };
      aiAnimRef.current = requestAnimationFrame(alignTick);
    }, 380));

    return clearAll;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAITurn, isSimulating, paused, handoffDelay, ballInHand, groups, config.difficulty, settings.pocketSize]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current);
      if (aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);
    };
  }, []);

  const handleRestart = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current);
    if (aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);
    const fresh = createInitialRack();
    ballsRef.current = fresh;
    ballsSV.value = packBalls(fresh);
    dropsRef.current = createEmptyDrops(fresh.length);
    pocketDropsSV.value = createEmptyDrops(fresh.length);
    setBalls(fresh);
    aimAngleRef.current = 0;
    setAimAngle(0); setPullRatio(0);
    setIsSimulating(false); setPaused(false); setHandoffDelay(false); setAiAiming(false);
    setRackMovingBalls({});
    setTurn('P1'); setGroups({ P1: null, P2: null });
    setIsBreak(true); setBallInHand(true); setGameOver(null);
    setBanner('Match restarted. Aim & shoot to break!');
  };

  const p2Label = config.mode === 'AI' ? `AI (${config.difficulty})` : 'Player Two';
  const playerLevel = Math.max(1, Math.floor((profile.xp || 0) / 250) + 1);
  const practiceRemaining = balls.filter((b) => b.id !== 0 && !b.pocketed).length;

  const displayBanner = handoffDelay
    ? 'PASSING CUE TO NEXT PLAYER...'
    : aiAiming
    ? 'AI IS ALIGNING THE SHOT...'
    : banner.toUpperCase();

  return (
    <View style={styles.container}>
      <StatusBar hidden />

      <View style={styles.topHud}>
        <TouchableOpacity style={styles.greenMenuBtn} onPress={() => setPaused(true)}>
          <View style={styles.menuBar} />
          <View style={styles.menuBar} />
          <View style={styles.menuBar} />
        </TouchableOpacity>

        <View style={styles.p1Section}>
          <PlayerHeaderGroup name="Player One" level={playerLevel} group={groups.P1} balls={balls} isActive={turn === 'P1'} align="left" />
        </View>

        <View style={[styles.avatarBox, styles.avatarP1Border, turn === 'P1' && styles.avatarActiveGlow]}>
          <Ionicons name="person" size={20} color="#60A5FA" />
          <View style={styles.avatarQBadge}><Text style={styles.avatarQText}>?</Text></View>
        </View>

        <View style={styles.centerEmblem}>
          <View style={[styles.emblemBall, { backgroundColor: '#FACC15', left: 5, top: 7 }]} />
          <View style={[styles.emblemBall, { backgroundColor: '#16A34A', right: 5, top: 7 }]} />
          <View style={[styles.emblemBall, { backgroundColor: '#DC2626', left: 11, top: 13 }]} />
        </View>

        {config.mode !== 'PRACTICE' && (
          <View style={[styles.avatarBox, styles.avatarP2Border, turn === 'P2' && styles.avatarActiveGlowP2]}>
            <Ionicons name="person" size={20} color="#60A5FA" />
            <View style={styles.avatarQBadge}><Text style={styles.avatarQText}>?</Text></View>
          </View>
        )}

        {config.mode !== 'PRACTICE' ? (
          <View style={styles.p2Section}>
            <PlayerHeaderGroup name={p2Label} level={config.mode === 'AI' ? (config.difficulty === 'MASTER' ? 5 : config.difficulty === 'PRO' ? 3 : 1) : 1} group={groups.P2} balls={balls} isActive={turn === 'P2'} align="right" />
          </View>
        ) : (
          <View style={styles.practiceBadge}>
            <Text style={styles.practiceTitle}>PRACTICE</Text>
            <Text style={styles.practiceSub}>{practiceRemaining} LEFT</Text>
          </View>
        )}

        <View style={styles.topRightTray}>
          <View style={styles.trayIconBox}>
            <View style={styles.cueBallIcon}><View style={styles.cueBallRedDot} /></View>
          </View>
          <TouchableOpacity style={styles.trayIconBox} onPress={() => setPaused(true)}>
            <Ionicons name="settings-outline" size={14} color="#E2E8F0" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.mainRow}>
        <View style={styles.leftPullerCol}>
          <PowerPuller disabled={!canInteract && !aiAiming} pullRatio={pullRatio} onPullChange={setPullRatio} onReleaseShot={(power) => executeShot(aimAngle, power)} height={Math.min(240, tableH * 0.94)} />
        </View>

        <View style={styles.verticalBannerCol}>
          <View style={styles.verticalBannerTrack}>
            <View style={styles.verticalBannerRotator}>
              <Text style={[styles.verticalBannerText, handoffDelay && { color: '#FACC15' }, aiAiming && { color: '#38BDF8' }]} numberOfLines={2}>
                {displayBanner}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.tableArea}>
          <PoolTable
            balls={balls} ballsSV={ballsSV} pocketDropsSV={pocketDropsSV}
            aimAngle={aimAngle} onChangeAim={setAimAngle} pullRatio={pullRatio}
            cueStick={equippedCue} canInteract={showAimGuide}
            ballInHand={ballInHand && canInteract} isBreak={isBreak}
            activeGroup={turn === 'P1' ? groups.P1 : groups.P2}
            pocketSize={settings.pocketSize} tapToShoot={settings.tapToShoot}
            onTapShoot={(angle) => executeShot(angle, 0.75)}
            onMoveCueBall={handleMoveCueBall} scale={scale}
          />
          <LongBallReturnRack balls={balls} height={tableH} rackMovingBalls={rackMovingBalls} />
        </View>
      </View>

      {settings.aimingWheel && (
        <View style={styles.aimWheelOverlay}>
          <AimWheel aimAngle={aimAngle} onChangeAim={setAimAngle} disabled={!canInteract} />
        </View>
      )}

      <Modal visible={paused || Boolean(gameOver)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {gameOver ? (
              <>
                <Text style={styles.modalTitle}>{gameOver.winner === 'P1' ? 'You Win!' : 'Game Over'}</Text>
                <Text style={styles.modalReason}>{gameOver.reason}</Text>
                <View style={styles.rewardRow}>
                  <Text style={styles.rewardText}>+{gameOver.coinsEarned} Coins</Text>
                  <Text style={styles.rewardText}>+{gameOver.xpEarned} XP</Text>
                </View>
                <TouchableOpacity style={styles.primaryBtn} onPress={handleRestart}><Text style={styles.primaryBtnText}>Play Again</Text></TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={onExit}><Text style={styles.secondaryBtnText}>Exit</Text></TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>Paused</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={() => setPaused(false)}><Text style={styles.primaryBtnText}>Resume</Text></TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={handleRestart}><Text style={styles.secondaryBtnText}>Restart</Text></TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={onExit}><Text style={styles.secondaryBtnText}>Exit</Text></TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B1422' },

  topHud: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, gap: 4 },
  greenMenuBtn: { width: 32, height: 32, borderRadius: 6, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#86EFAC', gap: 2.5 },
  menuBar: { width: 15, height: 2.5, borderRadius: 1.5, backgroundColor: '#FFFFFF' },
  p1Section: { flex: 1, alignItems: 'flex-end' },
  p2Section: { flex: 1, alignItems: 'flex-start' },

  playerGroup: { alignItems: 'flex-start', gap: 3 },
  nameplate: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#162338', borderWidth: 1, borderColor: '#2E4266', borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1, minWidth: 105, gap: 3 },
  nameplateActive: { borderColor: '#4ADE80' },
  starWrap: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  starNum: { color: '#FACC15', fontSize: 9, fontWeight: '900' },
  playerNameText: { color: '#F8FAFC', fontSize: 10, fontWeight: '800', flexShrink: 1 },

  socketsRow: { flexDirection: 'row', alignItems: 'center', gap: 2.5 },
  socketCircle: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#08101A', borderWidth: 1.2, borderColor: '#334155', alignItems: 'center', justifyContent: 'center' },
  socketDarkHole: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#05080E' },
  miniBall: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },

  avatarBox: { width: 34, height: 34, borderRadius: 6, backgroundColor: '#1E3A5F', alignItems: 'center', justifyContent: 'center', borderWidth: 2, position: 'relative' },
  avatarP1Border: { borderColor: '#38BDF8' },
  avatarP2Border: { borderColor: '#38BDF8' },
  avatarActiveGlow: { borderColor: '#22C55E' },
  avatarActiveGlowP2: { borderColor: '#22C55E' },
  avatarQBadge: { position: 'absolute', bottom: 0, right: 3, width: 11, height: 11, borderRadius: 5.5, backgroundColor: '#FACC15', alignItems: 'center', justifyContent: 'center' },
  avatarQText: { color: '#0F172A', fontSize: 7, fontWeight: '900' },

  centerEmblem: { width: 36, height: 36, borderRadius: 8, backgroundColor: '#162338', borderWidth: 1.5, borderColor: '#334155', position: 'relative' },
  emblemBall: { position: 'absolute', width: 10, height: 10, borderRadius: 5 },

  practiceBadge: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  practiceTitle: { color: COLORS.neonGreen, fontSize: 10, fontWeight: '900' },
  practiceSub: { color: COLORS.textSecondary, fontSize: 8, fontWeight: '700' },

  topRightTray: { width: 30, alignItems: 'center', justifyContent: 'center', gap: 3 },
  trayIconBox: { width: 26, height: 24, borderRadius: 5, backgroundColor: '#162338', borderWidth: 1, borderColor: '#334155', alignItems: 'center', justifyContent: 'center' },
  cueBallIcon: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#CBD5E1' },
  cueBallRedDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#DC2626' },

  // Reduced padding so table sits closer to screen edges
  mainRow: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingBottom: 4 },
  leftPullerCol: { width: 30, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },

  verticalBannerCol: { width: 26, height: '100%', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  verticalBannerTrack: { height: '86%', width: 22, borderRadius: 9, backgroundColor: 'rgba(15, 23, 42, 0.9)', borderWidth: 1, borderColor: '#2A3F63', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  verticalBannerRotator: { transform: [{ rotate: '90deg' }], width: 260, alignItems: 'center', justifyContent: 'center' },
  verticalBannerText: { color: COLORS.neonGreen, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.5, textAlign: 'center', textAlignVertical: 'center' },

  // Reduced padding from 10 → 4
  tableArea: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingBottom: 4 },

  rackWrap: { width: 26, marginLeft: 8, justifyContent: 'flex-end', alignItems: 'center' },
  rackPipe: { width: 24, height: '96%', borderRadius: 12, borderWidth: 2, borderColor: '#64748B', backgroundColor: '#17263B', paddingTop: 6, paddingBottom: 8, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  rackSlotsStack: { width: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  rackSlot: { alignItems: 'center', justifyContent: 'center' },

  aimWheelOverlay: { position: 'absolute', bottom: 6, left: 250, right: 30 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 340, backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.border, padding: 20, alignItems: 'center', gap: 10 },
  modalTitle: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '900' },
  modalReason: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center' },
  rewardRow: { flexDirection: 'row', gap: 16, marginVertical: 4 },
  rewardText: { color: COLORS.goldLight, fontSize: 13, fontWeight: '800' },
  primaryBtn: { width: '100%', backgroundColor: COLORS.neonGreen, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#0F172A', fontSize: 15, fontWeight: '900' },
  secondaryBtn: { width: '100%', backgroundColor: COLORS.cardElevated, borderRadius: 10, paddingVertical: 11, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  secondaryBtnText: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '800' },
});