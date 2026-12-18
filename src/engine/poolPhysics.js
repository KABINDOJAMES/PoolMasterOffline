import { TABLE } from '../constants/theme';

const FRICTION_BASE = 0.989;
const ROLLING_DECEL = 0.016;
const RESTITUTION_BALL = 0.95;
const RESTITUTION_RAIL = 0.84;
const MIN_SPEED = 0.025;
const MAX_SHOT_SPEED = 24;
const ROLL_SPIN_MULTIPLIER = 1.65;
const BASE_SUBSTEPS = 8;


export const TABLE_GEOM = {
  CUSHION_DEPTH: 11,
  CORNER_MOUTH: 35,
  CORNER_THROAT: 24,
  SIDE_MOUTH: 22.5,
  SIDE_THROAT: 15.5,
};

export const TABLE_POS = {
  HEAD_STRING_X: TABLE.RAIL + (TABLE.WIDTH - TABLE.RAIL * 2) * 0.25,
  MID_SPOT_X:    TABLE.RAIL + (TABLE.WIDTH - TABLE.RAIL * 2) * 0.50,
  FOOT_SPOT_X:   TABLE.RAIL + (TABLE.WIDTH - TABLE.RAIL * 2) * 0.75,
};

function cross3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize3(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function rotateVecAroundAxis(vec, axis, cosT, sinT) {
  const kDotV = axis.x * vec.x + axis.y * vec.y + axis.z * vec.z;
  const kCrossV = cross3(axis, vec);
  const oneMinusCos = 1 - cosT;
  return {
    x: vec.x * cosT + kCrossV.x * sinT + axis.x * kDotV * oneMinusCos,
    y: vec.y * cosT + kCrossV.y * sinT + axis.y * kDotV * oneMinusCos,
    z: vec.z * cosT + kCrossV.z * sinT + axis.z * kDotV * oneMinusCos,
  };
}

export function createInitialOrientation(tiltX = 0, tiltY = 0, rollAngle = 0) {
  let v = normalize3({ x: tiltX, y: tiltY, z: 1 });
  let u = { x: Math.sin(rollAngle), y: Math.cos(rollAngle), z: 0 };
  const uDotV = u.x * v.x + u.y * v.y + u.z * v.z;
  u = normalize3({
    x: u.x - uDotV * v.x,
    y: u.y - uDotV * v.y,
    z: u.z - uDotV * v.z,
  });
  const w = cross3(u, v);
  return { u, v, w };
}

export function rollBall3D(ball, dx, dy) {
  const dist = Math.hypot(dx, dy);
  if (dist < 0.00001) return;

  const axis = { x: -dy / dist, y: dx / dist, z: 0 };
  const angle = (dist / TABLE.BALL_RADIUS) * ROLL_SPIN_MULTIPLIER;
  const cosT = Math.cos(angle);
  const sinT = Math.sin(angle);

  const nextU = rotateVecAroundAxis(ball.u, axis, cosT, sinT);
  const nextV = rotateVecAroundAxis(ball.v, axis, cosT, sinT);

  const u = normalize3(nextU);
  const dot = nextV.x * u.x + nextV.y * u.y + nextV.z * u.z;
  const v = normalize3({
    x: nextV.x - dot * u.x,
    y: nextV.y - dot * u.y,
    z: nextV.z - dot * u.z,
  });
  const w = cross3(u, v);

  ball.u = u;
  ball.v = v;
  ball.w = w;
}


export function getPockets() {
  const { WIDTH, HEIGHT, RAIL, CORNER_POCKET_RADIUS, SIDE_POCKET_RADIUS } = TABLE;
  const midX = WIDTH / 2;

  return [
    { id: 'TL', x: RAIL + 3, y: RAIL + 3, r: CORNER_POCKET_RADIUS, type: 'corner' },
    { id: 'TR', x: WIDTH - RAIL - 3, y: RAIL + 3, r: CORNER_POCKET_RADIUS, type: 'corner' },
    { id: 'MT', x: midX, y: RAIL - 5, r: SIDE_POCKET_RADIUS, type: 'side' },
    { id: 'MB', x: midX, y: HEIGHT - RAIL + 5, r: SIDE_POCKET_RADIUS, type: 'side' },
    { id: 'BL', x: RAIL + 3, y: HEIGHT - RAIL - 3, r: CORNER_POCKET_RADIUS, type: 'corner' },
    { id: 'BR', x: WIDTH - RAIL - 3, y: HEIGHT - RAIL - 3, r: CORNER_POCKET_RADIUS, type: 'corner' },
  ];
}


export function getCushionSegments() {
  const { WIDTH, HEIGHT, RAIL } = TABLE;
  const {
    CUSHION_DEPTH: C,
    CORNER_MOUTH: cornerMouth,
    CORNER_THROAT: cornerThroat,
    SIDE_MOUTH: sideMouth,
    SIDE_THROAT: sideThroat,
  } = TABLE_GEOM;
  const midX = WIDTH / 2;
  const cx = WIDTH / 2;
  const cy = HEIGHT / 2;

  const makeSeg = (ax, ay, bx, by, towardX, towardY) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    if (nx * (towardX - mx) + ny * (towardY - my) < 0) {
      nx = -nx;
      ny = -ny;
    }
    return { ax, ay, bx, by, nx, ny };
  };

  return [
    // Main straight rail noses
    makeSeg(RAIL + cornerMouth, RAIL + C, midX - sideMouth, RAIL + C, cx, cy),
    makeSeg(midX + sideMouth, RAIL + C, WIDTH - RAIL - cornerMouth, RAIL + C, cx, cy),
    makeSeg(RAIL + cornerMouth, HEIGHT - RAIL - C, midX - sideMouth, HEIGHT - RAIL - C, cx, cy),
    makeSeg(midX + sideMouth, HEIGHT - RAIL - C, WIDTH - RAIL - cornerMouth, HEIGHT - RAIL - C, cx, cy),
    makeSeg(RAIL + C, RAIL + cornerMouth, RAIL + C, HEIGHT - RAIL - cornerMouth, cx, cy),
    makeSeg(WIDTH - RAIL - C, RAIL + cornerMouth, WIDTH - RAIL - C, HEIGHT - RAIL - cornerMouth, cx, cy),

    // Corner pocket jaws (45° parallel all the way into the hole)
    makeSeg(RAIL + cornerMouth, RAIL + C, RAIL + cornerThroat, RAIL, RAIL, RAIL),
    makeSeg(RAIL + C, RAIL + cornerMouth, RAIL, RAIL + cornerThroat, RAIL, RAIL),

    makeSeg(WIDTH - RAIL - cornerMouth, RAIL + C, WIDTH - RAIL - cornerThroat, RAIL, WIDTH - RAIL, RAIL),
    makeSeg(WIDTH - RAIL - C, RAIL + cornerMouth, WIDTH - RAIL, RAIL + cornerThroat, WIDTH - RAIL, RAIL),

    makeSeg(RAIL + cornerMouth, HEIGHT - RAIL - C, RAIL + cornerThroat, HEIGHT - RAIL, RAIL, HEIGHT - RAIL),
    makeSeg(RAIL + C, HEIGHT - RAIL - cornerMouth, RAIL, HEIGHT - RAIL - cornerThroat, RAIL, HEIGHT - RAIL),

    makeSeg(WIDTH - RAIL - cornerMouth, HEIGHT - RAIL - C, WIDTH - RAIL - cornerThroat, HEIGHT - RAIL, WIDTH - RAIL, HEIGHT - RAIL),
    makeSeg(WIDTH - RAIL - C, HEIGHT - RAIL - cornerMouth, WIDTH - RAIL, HEIGHT - RAIL - cornerThroat, WIDTH - RAIL, HEIGHT - RAIL),

    // Side pocket jaws
    makeSeg(midX - sideMouth, RAIL + C, midX - sideThroat, RAIL, midX, RAIL),
    makeSeg(midX + sideMouth, RAIL + C, midX + sideThroat, RAIL, midX, RAIL),
    makeSeg(midX - sideMouth, HEIGHT - RAIL - C, midX - sideThroat, HEIGHT - RAIL, midX, HEIGHT - RAIL),
    makeSeg(midX + sideMouth, HEIGHT - RAIL - C, midX + sideThroat, HEIGHT - RAIL, midX, HEIGHT - RAIL),
  ];
}



export function createInitialRack() {
  const { WIDTH, HEIGHT, BALL_RADIUS } = TABLE;
  const balls = [];

  
  balls.push({
    id: 0,
    x: WIDTH * 0.20,
    y: HEIGHT / 2,
    vx: 0,
    vy: 0,
    pocketed: false,
    ...createInitialOrientation(0, 0, 0),
  });

  const rackOrder = [
    [9],
    [12, 14],
    [4, 8, 2],
    [10, 1, 6, 7],
    [15, 5, 11, 13, 3],
  ];

  const apexX = TABLE_POS.FOOT_SPOT_X;
  const apexY = HEIGHT / 2;
  const rowSpacing = BALL_RADIUS * 1.74;
  const colSpacing = BALL_RADIUS * 2.02;

  rackOrder.forEach((row, rowIndex) => {
    const x = apexX + rowIndex * rowSpacing;
    const rowHeight = (row.length - 1) * colSpacing;
    const startY = apexY - rowHeight / 2;

    row.forEach((ballId, colIndex) => {
      const jitterX = (Math.random() - 0.5) * 0.06;
      const jitterY = (Math.random() - 0.5) * 0.06;
      balls.push({
        id: ballId,
        x: x + jitterX,
        y: startY + colIndex * colSpacing + jitterY,
        vx: 0,
        vy: 0,
        pocketed: false,
        ...createInitialOrientation(0, 0, 0),
      });
    });
  });

  return balls;
}

/**
 * FIXED: On break, cue ball MUST be inside the kitchen
 * (between left rail and head string at 0.25 * WIDTH).
 * Previously minX = WIDTH * 0.28 blocked the whole kitchen, so dragging
 * on first break was always rejected.
 */
export function isValidCueBallPosition(x, y, balls, breakOnly = false) {
  const { WIDTH, HEIGHT, RAIL, BALL_RADIUS } = TABLE;
  const C = TABLE_GEOM.CUSHION_DEPTH;

  const minX = RAIL + C + BALL_RADIUS + 1;
  const maxX = breakOnly
  ? TABLE_POS.HEAD_STRING_X - BALL_RADIUS
  : WIDTH - RAIL - C - BALL_RADIUS - 1;

  const minY = RAIL + C + BALL_RADIUS + 1;
  const maxY = HEIGHT - RAIL - C - BALL_RADIUS - 1;

  if (x < minX || x > maxX || y < minY || y > maxY) return false;

  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    if (Math.hypot(x - b.x, y - b.y) < BALL_RADIUS * 2.15) return false;
  }
  return true;
}

export function findSafeCueBallSpot(balls) {
  const { WIDTH, HEIGHT } = TABLE;
  const candidates = [
  { x: TABLE_POS.HEAD_STRING_X * 0.75, y: HEIGHT / 2 },     
  { x: TABLE_POS.HEAD_STRING_X * 0.75, y: HEIGHT * 0.35 },
  { x: TABLE_POS.HEAD_STRING_X * 0.75, y: HEIGHT * 0.65 },
  { x: WIDTH * 0.35, y: HEIGHT / 2 },  
];
  for (const pos of candidates) {
    if (isValidCueBallPosition(pos.x, pos.y, balls, false)) return pos;
  }
  for (let x = WIDTH * 0.18; x < WIDTH * 0.6; x += 15) {
    for (let y = TABLE.RAIL + 24; y < HEIGHT - TABLE.RAIL - 24; y += 15) {
      if (isValidCueBallPosition(x, y, balls, false)) return { x, y };
    }
  }
  return { x: WIDTH * 0.20, y: HEIGHT / 2 };
}

export function shootCueBall(balls, angleRad, powerRatio, powerBonus = 1.0) {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) return;
  const clampedPower = Math.max(0.08, Math.min(1, powerRatio));
  const curvedPower = Math.pow(clampedPower, 0.95);
  const speed = curvedPower * MAX_SHOT_SPEED * powerBonus;
  cue.vx = Math.cos(angleRad) * speed;
  cue.vy = Math.sin(angleRad) * speed;
}

export function stepPhysics(balls, turnEvents, timeScale = 1.0) {
  const { WIDTH, HEIGHT, RAIL, BALL_RADIUS } = TABLE;
  const pockets = getPockets();
  const segments = getCushionSegments();

  const substeps = Math.max(BASE_SUBSTEPS, Math.ceil(BASE_SUBSTEPS * timeScale));
  const dtPerStep = timeScale / substeps;

  for (let step = 0; step < substeps; step++) {
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.pocketed) continue;

      const stepDx = b.vx * dtPerStep;
      const stepDy = b.vy * dtPerStep;
      b.x += stepDx;
      b.y += stepDy;

      rollBall3D(b, stepDx, stepDy);

      // 1. Pocket capture
      let dropped = false;
      for (const p of pockets) {
        if (Math.hypot(b.x - p.x, b.y - p.y) < p.r * 0.96) {
          b.pocketed = true;
          const entryVx = b.vx;
          const entryVy = b.vy;
          b.vx = 0;
          b.vy = 0;
          turnEvents.pocketedIds.push(b.id);
          turnEvents.pocketDrops.push({
            id: b.id,
            startX: b.x,
            startY: b.y,
            pocketX: p.x,
            pocketY: p.y,
            vx: entryVx,
            vy: entryVy,
          });
          turnEvents.framePocketed = true;
          dropped = true;
          break;
        }
      }
      if (dropped) continue;

      // 2. Cushion & jaw collisions
      for (let s = 0; s < segments.length; s++) {
        const seg = segments[s];
        const abx = seg.bx - seg.ax;
        const aby = seg.by - seg.ay;
        const abLenSq = abx * abx + aby * aby || 1;
        const t = Math.max(0, Math.min(1, ((b.x - seg.ax) * abx + (b.y - seg.ay) * aby) / abLenSq));
        const qx = seg.ax + t * abx;
        const qy = seg.ay + t * aby;
        const dx = b.x - qx;
        const dy = b.y - qy;
        const dist = Math.hypot(dx, dy);

        if (dist < BALL_RADIUS) {
          const side = dx * seg.nx + dy * seg.ny;
          if (side >= -BALL_RADIUS * 0.45) {
            const nx = dist > 0.0001 ? dx / dist : seg.nx;
            const ny = dist > 0.0001 ? dy / dist : seg.ny;
            const pen = BALL_RADIUS - dist;
            b.x += nx * pen;
            b.y += ny * pen;

            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              b.vx -= (1 + RESTITUTION_RAIL) * vn * nx;
              b.vy -= (1 + RESTITUTION_RAIL) * vn * ny;
              turnEvents.railHit = true;
              turnEvents.frameRailHit = true;
            }
          }
        }
      }

      // 3. Outer boundary safety
      if (b.x < RAIL - 4) {
        b.x = RAIL - 4;
        b.vx = Math.abs(b.vx) * 0.5;
      } else if (b.x > WIDTH - RAIL + 4) {
        b.x = WIDTH - RAIL + 4;
        b.vx = -Math.abs(b.vx) * 0.5;
      }
      if (b.y < RAIL - 4) {
        b.y = RAIL - 4;
        b.vy = Math.abs(b.vy) * 0.5;
      } else if (b.y > HEIGHT - RAIL + 4) {
        b.y = HEIGHT - RAIL + 4;
        b.vy = -Math.abs(b.vy) * 0.5;
      }
    }

    // 4. Ball-to-Ball collisions
    const diameter = BALL_RADIUS * 2;
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.pocketed) continue;

      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 0 && dist < diameter) {
          if (turnEvents.firstHitId === null) {
            if (a.id === 0) turnEvents.firstHitId = b.id;
            else if (b.id === 0) turnEvents.firstHitId = a.id;
          }

          const nx = dx / dist;
          const ny = dy / dist;

          const overlap = (diameter - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const dvx = b.vx - a.vx;
          const dvy = b.vy - a.vy;
          const velAlongNormal = dvx * nx + dvy * ny;

          if (velAlongNormal < 0) {
            const impulse = (-(1 + RESTITUTION_BALL) * velAlongNormal) / 2;
            const ix = impulse * nx;
            const iy = impulse * ny;
            a.vx -= ix;
            a.vy -= iy;
            b.vx += ix;
            b.vy += iy;
            if (Math.abs(velAlongNormal) > 0.75) {
              turnEvents.frameBallHit = true;
            }
          }
        }
      }
    }
  }

  let anyMoving = false;
  for (const b of balls) {
    if (b.pocketed) continue;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 0) {
      const expDrag = Math.pow(FRICTION_BASE, timeScale);
      const decel = ROLLING_DECEL * timeScale;
      const nextSpeed = Math.max(0, speed * expDrag - decel);

      if (nextSpeed < MIN_SPEED) {
        b.vx = 0;
        b.vy = 0;
      } else {
        const ratio = nextSpeed / speed;
        b.vx *= ratio;
        b.vy *= ratio;
        anyMoving = true;
      }
    }
  }

  return anyMoving;
}

function intersectRaySegmentCapsule(ox, oy, dx, dy, seg, R, maxT) {
  let bestT = maxT;
  const p1x = seg.ax + seg.nx * R;
  const p1y = seg.ay + seg.ny * R;
  const vx = seg.bx - seg.ax;
  const vy = seg.by - seg.ay;
  const denom = dx * vy - dy * vx;

  if (Math.abs(denom) > 0.00001) {
    const qpx = p1x - ox;
    const qpy = p1y - oy;
    const t = (qpx * vy - qpy * vx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;
    if (t >= 0 && t < bestT && u >= 0 && u <= 1) bestT = t;
  }

  const endpoints = [
    [seg.ax, seg.ay],
    [seg.bx, seg.by],
  ];
  for (let i = 0; i < 2; i++) {
    const fx = ox - endpoints[i][0];
    const fy = oy - endpoints[i][1];
    const proj = fx * dx + fy * dy;
    const c = fx * fx + fy * fy - R * R;
    if (c > 0 && proj > 0) continue;
    const disc = proj * proj - c;
    if (disc < 0) continue;
    const t = -proj - Math.sqrt(disc);
    if (t >= 0 && t < bestT) bestT = t;
  }

  return bestT;
}

export function computeAimPrediction(balls, angleRad, deflectionLength = 75, maxRay = 1000) {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) return null;

  const { BALL_RADIUS } = TABLE;
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  const collisionDist = BALL_RADIUS * 2;
  const segments = getCushionSegments();

  let closestT = maxRay;
  let hitBall = null;

  for (let i = 0; i < segments.length; i++) {
    closestT = intersectRaySegmentCapsule(cue.x, cue.y, dx, dy, segments[i], BALL_RADIUS, closestT);
  }

  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const fx = cue.x - b.x;
    const fy = cue.y - b.y;
    const proj = fx * dx + fy * dy;
    const c = fx * fx + fy * fy - collisionDist * collisionDist;

    if (c > 0 && proj > 0) continue;
    const discriminant = proj * proj - c;
    if (discriminant < 0) continue;

    const t = -proj - Math.sqrt(discriminant);
    if (t >= 0 && t < closestT) {
      closestT = t;
      hitBall = b;
    }
  }

  const ghostX = cue.x + dx * closestT;
  const ghostY = cue.y + dy * closestT;

  let targetStart = null;
  let targetEnd = null;
  let cueDeflectStart = null;
  let cueDeflectEnd = null;

  if (hitBall) {
    const nxRaw = hitBall.x - ghostX;
    const nyRaw = hitBall.y - ghostY;
    const nLen = Math.hypot(nxRaw, nyRaw) || 1;
    const nx = nxRaw / nLen;
    const ny = nyRaw / nLen;

    const cutCos = Math.max(0.15, dx * nx + dy * ny);
    const visibleTargetLen = deflectionLength * (0.45 + 0.55 * cutCos);

    targetStart = {
      x: hitBall.x + nx * BALL_RADIUS,
      y: hitBall.y + ny * BALL_RADIUS,
    };
    targetEnd = {
      x: hitBall.x + nx * (BALL_RADIUS + visibleTargetLen),
      y: hitBall.y + ny * (BALL_RADIUS + visibleTargetLen),
      ballId: hitBall.id,
    };

    const dot = dx * nx + dy * ny;
    const txRaw = dx - dot * nx;
    const tyRaw = dy - dot * ny;
    const tLen = Math.hypot(txRaw, tyRaw);

    if (tLen > 0.06) {
      const tx = txRaw / tLen;
      const ty = tyRaw / tLen;
      const visibleDeflectLen = deflectionLength * 0.68 * Math.min(1, tLen * 1.15);

      cueDeflectStart = {
        x: ghostX + tx * BALL_RADIUS,
        y: ghostY + ty * BALL_RADIUS,
      };
      cueDeflectEnd = {
        x: ghostX + tx * (BALL_RADIUS + visibleDeflectLen),
        y: ghostY + ty * (BALL_RADIUS + visibleDeflectLen),
      };
    }
  }

  return {
    startX: cue.x,
    startY: cue.y,
    ghostX,
    ghostY,
    hitBallId: hitBall ? hitBall.id : null,
    targetStart,
    targetEnd,
    cueDeflectStart,
    cueDeflectEnd,
  };
}

export function computeAIShot(balls, aiGroup, difficulty = 'PRO') {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) return { angle: 0, power: 0.65 };
  const pockets = getPockets();
  const { BALL_RADIUS } = TABLE;

  const isTargetBall = (id) => {
    if (id === 0) return false;
    if (aiGroup === 'SOLIDS') return id >= 1 && id <= 7;
    if (aiGroup === 'STRIPES') return id >= 9 && id <= 15;
    if (aiGroup === 'EIGHT') return id === 8;
    return id !== 8;
  };

  const candidates = balls.filter((b) => !b.pocketed && isTargetBall(b.id));
  const fallbackTargets =
    candidates.length > 0 ? candidates : balls.filter((b) => !b.pocketed && b.id !== 0);

  let bestShot = null;
  let bestScore = -Infinity;

  for (const target of fallbackTargets) {
    for (const pocket of pockets) {
      const toPocketX = pocket.x - target.x;
      const toPocketY = pocket.y - target.y;
      const distToPocket = Math.hypot(toPocketX, toPocketY) || 1;
      const dirX = toPocketX / distToPocket;
      const dirY = toPocketY / distToPocket;

      const ghostX = target.x - dirX * (BALL_RADIUS * 2);
      const ghostY = target.y - dirY * (BALL_RADIUS * 2);

      const cueToGhostX = ghostX - cue.x;
      const cueToGhostY = ghostY - cue.y;
      const distCueToGhost = Math.hypot(cueToGhostX, cueToGhostY) || 1;
      const shotDirX = cueToGhostX / distCueToGhost;
      const shotDirY = cueToGhostY / distCueToGhost;

      const alignment = shotDirX * dirX + shotDirY * dirY;
      if (alignment < 0.25) continue;

      const angle = Math.atan2(shotDirY, shotDirX);
      const prediction = computeAimPrediction(balls, angle, 68, distCueToGhost + 10);

      const obstructed = !prediction || prediction.hitBallId !== target.id;
      const score =
        alignment * 120 -
        distToPocket * 0.12 -
        distCueToGhost * 0.08 -
        (obstructed ? 180 : 0);

      if (score > bestScore) {
        bestScore = score;
        const rawPower = Math.min(0.9, Math.max(0.42, (distCueToGhost + distToPocket) / 640));
        bestShot = { angle, power: rawPower };
      }
    }
  }

  if (!bestShot) {
    const anyBall = fallbackTargets[0];
    const angle = anyBall ? Math.atan2(anyBall.y - cue.y, anyBall.x - cue.x) : 0;
    bestShot = { angle, power: 0.65 };
  }

  const jitterMap = { ROOKIE: 0.09, PRO: 0.032, MASTER: 0.008 };
  const spread = jitterMap[difficulty] ?? 0.032;
  const error = (Math.random() - 0.5) * spread;

  return {
    angle: bestShot.angle + error,
    power: bestShot.power,
  };
}