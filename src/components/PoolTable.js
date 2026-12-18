import React, { useMemo, useRef, useEffect } from 'react';
import { View, PanResponder, Platform, StyleSheet } from 'react-native';
import {
  Canvas,
  Circle,
  Group,
  Line,
  Path,
  Rect,
  RoundedRect,
  Skia,
  RadialGradient,
  LinearGradient,
  Text as SkiaText,
  matchFont,
  vec,
} from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';
import { COLORS, TABLE, BALL_COLORS } from '../constants/theme';
import {
  getPockets,
  computeAimPrediction,
  isValidCueBallPosition,
  TABLE_GEOM,
  TABLE_POS,
} from '../engine/poolPhysics';
import { getBallGroup, getRemainingCount } from '../engine/rules8Ball';

const CANVAS_PAD = 170;

function normalizeAngle(rad) {
  let a = rad;
  while (a <= -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;
  return a;
}

function buildPolarCapSkPath(R, ax, ay, az, h) {
  'worklet';
  const axy = Math.hypot(ax, ay);
  const rCap = Math.sqrt(Math.max(0, 1 - h * h));

  if (axy < 0.001) {
    if (az <= h) return Skia.Path.Make();
    const safeAz = Math.abs(az) < 0.0001 ? 0.0001 : az;
    const ratio = h / safeAz;
    const discR = R * Math.sqrt(Math.max(0, 1 - ratio * ratio));
    const rStr = discR.toFixed(2);
    return (
      Skia.Path.MakeFromSVGString(
        `M -${rStr},0 A ${rStr},${rStr} 0 1,0 ${rStr},0 A ${rStr},${rStr} 0 1,0 -${rStr},0 Z`
      ) || Skia.Path.Make()
    );
  }

  const e2x = -ay / axy;
  const e2y = ax / axy;
  const e3x = (-az * ax) / axy;
  const e3y = (-az * ay) / axy;

  const k = -(h * az) / (rCap * axy);
  if (k >= 1) return Skia.Path.Make();

  const tMax = k <= -1 ? Math.PI : Math.acos(k);
  const steps = 14;
  let d = '';

  for (let i = 0; i <= steps; i++) {
    const t = -tMax + (2 * tMax * i) / steps;
    const cosT = Math.cos(t);
    const sinT = Math.sin(t);
    const px = (h * ax + rCap * (cosT * e3x + sinT * e2x)) * R;
    const py = (h * ay + rCap * (cosT * e3y + sinT * e2y)) * R;
    d += `${i === 0 ? 'M' : 'L'} ${px.toFixed(2)},${py.toFixed(2)} `;
  }

  if (k > -1) {
    const endX = h * ax + rCap * (Math.cos(tMax) * e3x + Math.sin(tMax) * e2x);
    const endY = h * ay + rCap * (Math.cos(tMax) * e3y + Math.sin(tMax) * e2y);
    const startX = h * ax + rCap * (Math.cos(-tMax) * e3x + Math.sin(-tMax) * e2x);
    const startY = h * ay + rCap * (Math.cos(-tMax) * e3y + Math.sin(-tMax) * e2y);

    const aEnd = Math.atan2(endY, endX);
    const aStart = Math.atan2(startY, startX);
    let diff = aStart - aEnd;
    while (diff <= -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;

    const rimR = R * 1.12;
    const arcSteps = 6;
    for (let i = 1; i <= arcSteps; i++) {
      const a = aEnd + (diff * i) / arcSteps;
      d += `L ${(Math.cos(a) * rimR).toFixed(2)},${(Math.sin(a) * rimR).toFixed(2)} `;
    }
  }

  d += 'Z';
  return Skia.Path.MakeFromSVGString(d) || Skia.Path.Make();
}


const StaticTableLayer = React.memo(function StaticTableLayer({ pockets }) {
  const { WIDTH, HEIGHT, RAIL } = TABLE;
  const {
    CUSHION_DEPTH: C,
    CORNER_MOUTH: cornerMouth,
    CORNER_THROAT: cornerThroat,
    SIDE_MOUTH: sideMouth,
    SIDE_THROAT: sideThroat,
  } = TABLE_GEOM;
  const midX = WIDTH / 2;
  const midY = HEIGHT / 2;
  const tableR = RAIL + 3;            // 24 — concentric with corner pocket centers
  const capSize = RAIL + cornerThroat; // 45 — flush with the pocket lip & cushion start

  const { tableClip, feltClip, cushions, railStrips } = useMemo(() => {
    const make = (svgStr) => Skia.Path.MakeFromSVGString(svgStr);
    const makeRounded = (x, y, w, h, r) =>
      make(
        `M ${x + r},${y} ` +
        `L ${x + w - r},${y} Q ${x + w},${y} ${x + w},${y + r} ` +
        `L ${x + w},${y + h - r} Q ${x + w},${y + h} ${x + w - r},${y + h} ` +
        `L ${x + r},${y + h} Q ${x},${y + h} ${x},${y + h - r} ` +
        `L ${x},${y + r} Q ${x},${y} ${x + r},${y} Z`
      );

    const B = 3.8;                        // Molded bevel height (~35% of 11 px cushion depth)
    const S = 5.5;                        // Tight dark strip along each cushion nose
    const cInset = cornerMouth - B + 1.1; // 32.3 — stays 1.1 px strictly inside 45° jaw
    const sInset = sideMouth - 1.4;       // 21.1 — stays ~1.0 px inside 32.5° side jaw

    const cList = [
      // Top-Left
      {
        id: 'TL',
        body: make(
          `M ${RAIL + cornerThroat},${RAIL} L ${midX - sideThroat},${RAIL} ` +
          `L ${midX - sideMouth},${RAIL + C} L ${RAIL + cornerMouth},${RAIL + C} Z`
        ),
        topFace: make(
          `M ${RAIL + cornerThroat},${RAIL} L ${midX - sideThroat},${RAIL} ` +
          `L ${midX - sInset},${RAIL + C - B} L ${RAIL + cInset},${RAIL + C - B} Z`
        ),
        ridgeP1: vec(RAIL + cInset, RAIL + C - B),
        ridgeP2: vec(midX - sInset, RAIL + C - B),
        gradStart: vec(0, RAIL),
        gradEnd: vec(0, RAIL + C),
        jawShades: [
          make(`M ${RAIL + cornerThroat},${RAIL} L ${RAIL + cornerMouth},${RAIL + C} L ${RAIL + cInset},${RAIL + C - B} Z`),
          make(`M ${midX - sideThroat},${RAIL} L ${midX - sideMouth},${RAIL + C} L ${midX - sInset},${RAIL + C - B} Z`),
        ],
      },
      // Top-Right
      {
        id: 'TR',
        body: make(
          `M ${midX + sideThroat},${RAIL} L ${WIDTH - RAIL - cornerThroat},${RAIL} ` +
          `L ${WIDTH - RAIL - cornerMouth},${RAIL + C} L ${midX + sideMouth},${RAIL + C} Z`
        ),
        topFace: make(
          `M ${midX + sideThroat},${RAIL} L ${WIDTH - RAIL - cornerThroat},${RAIL} ` +
          `L ${WIDTH - RAIL - cInset},${RAIL + C - B} L ${midX + sInset},${RAIL + C - B} Z`
        ),
        ridgeP1: vec(midX + sInset, RAIL + C - B),
        ridgeP2: vec(WIDTH - RAIL - cInset, RAIL + C - B),
        gradStart: vec(0, RAIL),
        gradEnd: vec(0, RAIL + C),
        jawShades: [
          make(`M ${midX + sideThroat},${RAIL} L ${midX + sideMouth},${RAIL + C} L ${midX + sInset},${RAIL + C - B} Z`),
          make(`M ${WIDTH - RAIL - cornerThroat},${RAIL} L ${WIDTH - RAIL - cornerMouth},${RAIL + C} L ${WIDTH - RAIL - cInset},${RAIL + C - B} Z`),
        ],
      },
      // Bottom-Left
      {
        id: 'BL',
        body: make(
          `M ${RAIL + cornerThroat},${HEIGHT - RAIL} L ${midX - sideThroat},${HEIGHT - RAIL} ` +
          `L ${midX - sideMouth},${HEIGHT - RAIL - C} L ${RAIL + cornerMouth},${HEIGHT - RAIL - C} Z`
        ),
        topFace: make(
          `M ${RAIL + cornerThroat},${HEIGHT - RAIL} L ${midX - sideThroat},${HEIGHT - RAIL} ` +
          `L ${midX - sInset},${HEIGHT - RAIL - C + B} L ${RAIL + cInset},${HEIGHT - RAIL - C + B} Z`
        ),
        ridgeP1: vec(RAIL + cInset, HEIGHT - RAIL - C + B),
        ridgeP2: vec(midX - sInset, HEIGHT - RAIL - C + B),
        gradStart: vec(0, HEIGHT - RAIL),
        gradEnd: vec(0, HEIGHT - RAIL - C),
        jawShades: [
          make(`M ${RAIL + cornerThroat},${HEIGHT - RAIL} L ${RAIL + cornerMouth},${HEIGHT - RAIL - C} L ${RAIL + cInset},${HEIGHT - RAIL - C + B} Z`),
          make(`M ${midX - sideThroat},${HEIGHT - RAIL} L ${midX - sideMouth},${HEIGHT - RAIL - C} L ${midX - sInset},${HEIGHT - RAIL - C + B} Z`),
        ],
      },
      // Bottom-Right
      {
        id: 'BR',
        body: make(
          `M ${midX + sideThroat},${HEIGHT - RAIL} L ${WIDTH - RAIL - cornerThroat},${HEIGHT - RAIL} ` +
          `L ${WIDTH - RAIL - cornerMouth},${HEIGHT - RAIL - C} L ${midX + sideMouth},${HEIGHT - RAIL - C} Z`
        ),
        topFace: make(
          `M ${midX + sideThroat},${HEIGHT - RAIL} L ${WIDTH - RAIL - cornerThroat},${HEIGHT - RAIL} ` +
          `L ${WIDTH - RAIL - cInset},${HEIGHT - RAIL - C + B} L ${midX + sInset},${HEIGHT - RAIL - C + B} Z`
        ),
        ridgeP1: vec(midX + sInset, HEIGHT - RAIL - C + B),
        ridgeP2: vec(WIDTH - RAIL - cInset, HEIGHT - RAIL - C + B),
        gradStart: vec(0, HEIGHT - RAIL),
        gradEnd: vec(0, HEIGHT - RAIL - C),
        jawShades: [
          make(`M ${midX + sideThroat},${HEIGHT - RAIL} L ${midX + sideMouth},${HEIGHT - RAIL - C} L ${midX + sInset},${HEIGHT - RAIL - C + B} Z`),
          make(`M ${WIDTH - RAIL - cornerThroat},${HEIGHT - RAIL} L ${WIDTH - RAIL - cornerMouth},${HEIGHT - RAIL - C} L ${WIDTH - RAIL - cInset},${HEIGHT - RAIL - C + B} Z`),
        ],
      },
      // Left
      {
        id: 'L',
        body: make(
          `M ${RAIL},${RAIL + cornerThroat} L ${RAIL + C},${RAIL + cornerMouth} ` +
          `L ${RAIL + C},${HEIGHT - RAIL - cornerMouth} L ${RAIL},${HEIGHT - RAIL - cornerThroat} Z`
        ),
        topFace: make(
          `M ${RAIL},${RAIL + cornerThroat} L ${RAIL + C - B},${RAIL + cInset} ` +
          `L ${RAIL + C - B},${HEIGHT - RAIL - cInset} L ${RAIL},${HEIGHT - RAIL - cornerThroat} Z`
        ),
        ridgeP1: vec(RAIL + C - B, RAIL + cInset),
        ridgeP2: vec(RAIL + C - B, HEIGHT - RAIL - cInset),
        gradStart: vec(RAIL, 0),
        gradEnd: vec(RAIL + C, 0),
        jawShades: [
          make(`M ${RAIL},${RAIL + cornerThroat} L ${RAIL + C},${RAIL + cornerMouth} L ${RAIL + C - B},${RAIL + cInset} Z`),
          make(`M ${RAIL},${HEIGHT - RAIL - cornerThroat} L ${RAIL + C},${HEIGHT - RAIL - cornerMouth} L ${RAIL + C - B},${HEIGHT - RAIL - cInset} Z`),
        ],
      },
      // Right
      {
        id: 'R',
        body: make(
          `M ${WIDTH - RAIL},${RAIL + cornerThroat} L ${WIDTH - RAIL - C},${RAIL + cornerMouth} ` +
          `L ${WIDTH - RAIL - C},${HEIGHT - RAIL - cornerMouth} L ${WIDTH - RAIL},${HEIGHT - RAIL - cornerThroat} Z`
        ),
        topFace: make(
          `M ${WIDTH - RAIL},${RAIL + cornerThroat} L ${WIDTH - RAIL - C + B},${RAIL + cInset} ` +
          `L ${WIDTH - RAIL - C + B},${HEIGHT - RAIL - cInset} L ${WIDTH - RAIL},${HEIGHT - RAIL - cornerThroat} Z`
        ),
        ridgeP1: vec(WIDTH - RAIL - C + B, RAIL + cInset),
        ridgeP2: vec(WIDTH - RAIL - C + B, HEIGHT - RAIL - cInset),
        gradStart: vec(WIDTH - RAIL, 0),
        gradEnd: vec(WIDTH - RAIL - C, 0),
        jawShades: [
          make(`M ${WIDTH - RAIL},${RAIL + cornerThroat} L ${WIDTH - RAIL - C},${RAIL + cornerMouth} L ${WIDTH - RAIL - C + B},${RAIL + cInset} Z`),
          make(`M ${WIDTH - RAIL},${HEIGHT - RAIL - cornerThroat} L ${WIDTH - RAIL - C},${HEIGHT - RAIL - cornerMouth} L ${WIDTH - RAIL - C + B},${HEIGHT - RAIL - cInset} Z`),
        ],
      },
    ];

    // Tight dark strips hugging each cushion nose (no blurry shadow halo)
    const strips = [
      { id: 'TL', x: RAIL + cornerMouth, y: RAIL + C, w: midX - sideMouth - (RAIL + cornerMouth), h: S, start: vec(0, RAIL + C), end: vec(0, RAIL + C + S), a: 0.34 },
      { id: 'TR', x: midX + sideMouth, y: RAIL + C, w: WIDTH - RAIL - cornerMouth - (midX + sideMouth), h: S, start: vec(0, RAIL + C), end: vec(0, RAIL + C + S), a: 0.34 },
      { id: 'BL', x: RAIL + cornerMouth, y: HEIGHT - RAIL - C - S, w: midX - sideMouth - (RAIL + cornerMouth), h: S, start: vec(0, HEIGHT - RAIL - C), end: vec(0, HEIGHT - RAIL - C - S), a: 0.24 },
      { id: 'BR', x: midX + sideMouth, y: HEIGHT - RAIL - C - S, w: WIDTH - RAIL - cornerMouth - (midX + sideMouth), h: S, start: vec(0, HEIGHT - RAIL - C), end: vec(0, HEIGHT - RAIL - C - S), a: 0.24 },
      { id: 'L', x: RAIL + C, y: RAIL + cornerMouth, w: S, h: HEIGHT - (RAIL + cornerMouth) * 2, start: vec(RAIL + C, 0), end: vec(RAIL + C + S, 0), a: 0.3 },
      { id: 'R', x: WIDTH - RAIL - C - S, y: RAIL + cornerMouth, w: S, h: HEIGHT - (RAIL + cornerMouth) * 2, start: vec(WIDTH - RAIL - C, 0), end: vec(WIDTH - RAIL - C - S, 0), a: 0.3 },
    ];

    return {
      tableClip: makeRounded(0, 0, WIDTH, HEIGHT, tableR),
      feltClip: make(`M ${RAIL},${RAIL} H ${WIDTH - RAIL} V ${HEIGHT - RAIL} H ${RAIL} Z`),
      cushions: cList,
      railStrips: strips,
    };
  }, [WIDTH, HEIGHT, RAIL, C, cornerMouth, cornerThroat, sideMouth, sideThroat, midX]);

  const longRailDots = [0.16, 0.28, 0.4, 0.6, 0.72, 0.84];
  const shortRailDots = [0.28, 0.5, 0.72];

  return (
    <Group>
      {/* Subtle outer table drop shadow */}
      <RoundedRect x={0} y={5} width={WIDTH} height={HEIGHT} r={tableR} color="rgba(0,0,0,0.46)" />

      <Group clip={tableClip}>
        {/* 1. Satin mahogany rails */}
        <Rect x={0} y={0} width={WIDTH} height={HEIGHT} color="#58120F" />
        <Rect x={0} y={0} width={WIDTH} height={RAIL}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(0, RAIL)}
            colors={['#430D0A', '#8D231E', '#A12E28', '#6B1713', '#3D0B09']}
            positions={[0, 0.2, 0.45, 0.8, 1]}
          />
        </Rect>
        <Rect x={0} y={HEIGHT - RAIL} width={WIDTH} height={RAIL}>
          <LinearGradient
            start={vec(0, HEIGHT - RAIL)}
            end={vec(0, HEIGHT)}
            colors={['#3D0B09', '#6B1713', '#A12E28', '#8D231E', '#430D0A']}
            positions={[0, 0.2, 0.55, 0.8, 1]}
          />
        </Rect>
        <Rect x={0} y={0} width={RAIL} height={HEIGHT}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(RAIL, 0)}
            colors={['#430D0A', '#8D231E', '#A12E28', '#6B1713', '#3D0B09']}
            positions={[0, 0.2, 0.45, 0.8, 1]}
          />
        </Rect>
        <Rect x={WIDTH - RAIL} y={0} width={RAIL} height={HEIGHT}>
          <LinearGradient
            start={vec(WIDTH - RAIL, 0)}
            end={vec(WIDTH, 0)}
            colors={['#3D0B09', '#6B1713', '#A12E28', '#8D231E', '#430D0A']}
            positions={[0, 0.2, 0.55, 0.8, 1]}
          />
        </Rect>

        {/* 2. Brushed gunmetal-silver corner castings (stop flush at cushion start) */}
        {[
          {
            x: 0, y: 0, sx: 0, sy: 0, ex: capSize, ey: capSize,
            seams: [[capSize, 0, capSize, RAIL], [0, capSize, RAIL, capSize]],
            sheens: [[capSize - 1.5, 1, capSize - 1.5, RAIL - 1], [1, capSize - 1.5, RAIL - 1, capSize - 1.5]],
          },
          {
            x: WIDTH - capSize, y: 0, sx: WIDTH, sy: 0, ex: WIDTH - capSize, ey: capSize,
            seams: [[WIDTH - capSize, 0, WIDTH - capSize, RAIL], [WIDTH - RAIL, capSize, WIDTH, capSize]],
            sheens: [[WIDTH - capSize + 1.5, 1, WIDTH - capSize + 1.5, RAIL - 1], [WIDTH - RAIL + 1, capSize - 1.5, WIDTH - 1, capSize - 1.5]],
          },
          {
            x: 0, y: HEIGHT - capSize, sx: 0, sy: HEIGHT, ex: capSize, ey: HEIGHT - capSize,
            seams: [[capSize, HEIGHT - RAIL, capSize, HEIGHT], [0, HEIGHT - capSize, RAIL, HEIGHT - capSize]],
            sheens: [[capSize - 1.5, HEIGHT - RAIL + 1, capSize - 1.5, HEIGHT - 1], [1, HEIGHT - capSize + 1.5, RAIL - 1, HEIGHT - capSize + 1.5]],
          },
          {
            x: WIDTH - capSize, y: HEIGHT - capSize, sx: WIDTH, sy: HEIGHT, ex: WIDTH - capSize, ey: HEIGHT - capSize,
            seams: [[WIDTH - capSize, HEIGHT - RAIL, WIDTH - capSize, HEIGHT], [WIDTH - RAIL, HEIGHT - capSize, WIDTH, HEIGHT - capSize]],
            sheens: [[WIDTH - capSize + 1.5, HEIGHT - RAIL + 1, WIDTH - capSize + 1.5, HEIGHT - 1], [WIDTH - RAIL + 1, HEIGHT - capSize + 1.5, WIDTH - 1, HEIGHT - capSize + 1.5]],
          },
        ].map((cap, idx) => (
          <Group key={`cap-${idx}`}>
            <Rect x={cap.x} y={cap.y} width={capSize} height={capSize}>
              <LinearGradient
                start={vec(cap.sx, cap.sy)}
                end={vec(cap.ex, cap.ey)}
                colors={['#2C3645', '#6E7F94', '#A8B5C6', '#4E5D70', '#1E2733']}
                positions={[0, 0.2, 0.48, 0.78, 1]}
              />
            </Rect>
            {cap.seams.map(([x1, y1, x2, y2], sIdx) => (
              <Line key={`sm-${sIdx}`} p1={vec(x1, y1)} p2={vec(x2, y2)} color="rgba(16, 8, 8, 0.7)" strokeWidth={1.5} />
            ))}
            {cap.sheens.map(([x1, y1, x2, y2], sIdx) => (
              <Line key={`sh-${sIdx}`} p1={vec(x1, y1)} p2={vec(x2, y2)} color="rgba(226, 232, 240, 0.35)" strokeWidth={1} />
            ))}
          </Group>
        ))}

        {/* 3. Tight outer maroon pocket liner (behind feltClip so it frames wood/chrome only) */}
        {pockets.map((p) => (
          <Circle key={`rim-${p.id}`} cx={p.x} cy={p.y} r={p.r + 0.9} color="#2D0908" />
        ))}

        {/* 4. Playing bed, tight dark rail strips & molded 3D blue cushions (zero black outlines) */}
        <Group clip={feltClip}>
          <Rect x={RAIL} y={RAIL} width={WIDTH - RAIL * 2} height={HEIGHT - RAIL * 2}>
            <RadialGradient
              c={vec(midX, midY - 8)}
              r={WIDTH * 0.56}
              colors={['#43A7D8', '#2788BA', '#15587F']}
              positions={[0, 0.62, 1]}
            />
          </Rect>

          <Line
            p1={vec(TABLE_POS.HEAD_STRING_X, RAIL)}
            p2={vec(TABLE_POS.HEAD_STRING_X, HEIGHT - RAIL)}
            color="rgba(255,255,255,0.28)"
            strokeWidth={1.1}
          />
          <Circle cx={TABLE_POS.HEAD_STRING_X} cy={midY} r={2} color="rgba(255,255,255,0.42)" />
          <Circle cx={TABLE_POS.FOOT_SPOT_X} cy={midY} r={2} color="rgba(255,255,255,0.42)" />

          {railStrips.map((st) => (
            <Rect key={`strip-${st.id}`} x={st.x} y={st.y} width={st.w} height={st.h}>
              <LinearGradient
                start={st.start}
                end={st.end}
                colors={[`rgba(3, 22, 38, ${st.a})`, 'rgba(3, 22, 38, 0)']}
              />
            </Rect>
          ))}

          {cushions.map((c) =>
            c.body && c.topFace ? (
              <Group key={`cush-${c.id}`}>
                <Path path={c.body}>
                  <LinearGradient
                    start={c.gradStart}
                    end={c.gradEnd}
                    colors={['#145C84', '#227EAD', '#0B4364']}
                    positions={[0, 0.52, 1]}
                  />
                </Path>
                <Path path={c.topFace}>
                  <LinearGradient
                    start={c.gradStart}
                    end={c.gradEnd}
                    colors={['#3A9ED1', '#48AEE0', '#2381B5']}
                    positions={[0, 0.42, 1]}
                  />
                </Path>
                {c.jawShades.map((jp, jIdx) =>
                  jp ? <Path key={jIdx} path={jp} color="rgba(4, 28, 46, 0.45)" /> : null
                )}
                <Line
                  p1={c.ridgeP1}
                  p2={c.ridgeP2}
                  color="rgba(186, 230, 253, 0.4)"
                  strokeWidth={0.9}
                  strokeCap="round"
                />
              </Group>
            ) : null
          )}
        </Group>

        {/* 5. Pure circular pocket wells drawn over rail/cap edges for clean cutoffs */}
        {pockets.map((p) => {
          const isCorner = p.type === 'corner';
          const gx = p.x + (isCorner ? (p.x < midX ? 2.2 : -2.2) : 0);
          const gy = p.y + (isCorner ? (p.y < midY ? 2.2 : -2.2) : (p.y < midY ? 2.4 : -2.4));
          return (
            <Circle key={p.id} cx={p.x} cy={p.y} r={p.r}>
              <RadialGradient
                c={vec(gx, gy)}
                r={p.r * 1.02}
                colors={['#000000', '#050202', '#3F100D']}
                positions={[0, 0.7, 1]}
              />
            </Circle>
          );
        })}

        {/* Thin continuous mahogany rim bridging the outer edge of side pockets */}
        <Rect x={midX - 24} y={0} width={48} height={2.2} color="#3B0B09" />
        <Rect x={midX - 24} y={HEIGHT - 2.2} width={48} height={2.2} color="#3B0B09" />

        {/* 6. Pearl rail diamonds (3 per segment) */}
        {longRailDots.map((r) => (
          <Group key={`ld-${r}`}>
            <Circle cx={WIDTH * r} cy={RAIL / 2} r={1.6} color="rgba(0,0,0,0.34)" />
            <Circle cx={WIDTH * r} cy={RAIL / 2 - 0.25} r={1.25} color="#E2E8F0" />
            <Circle cx={WIDTH * r} cy={HEIGHT - RAIL / 2} r={1.6} color="rgba(0,0,0,0.34)" />
            <Circle cx={WIDTH * r} cy={HEIGHT - RAIL / 2 - 0.25} r={1.25} color="#E2E8F0" />
          </Group>
        ))}
        {shortRailDots.map((r) => (
          <Group key={`sd-${r}`}>
            <Circle cx={RAIL / 2} cy={HEIGHT * r} r={1.6} color="rgba(0,0,0,0.34)" />
            <Circle cx={RAIL / 2} cy={HEIGHT * r - 0.25} r={1.25} color="#E2E8F0" />
            <Circle cx={WIDTH - RAIL / 2} cy={HEIGHT * r} r={1.6} color="rgba(0,0,0,0.34)" />
            <Circle cx={WIDTH - RAIL / 2} cy={HEIGHT * r - 0.25} r={1.25} color="#E2E8F0" />
          </Group>
        ))}
      </Group>

      {/* Outer metallic edge rim matching corner chrome radius */}
      <RoundedRect
        x={0.75}
        y={0.75}
        width={WIDTH - 1.5}
        height={HEIGHT - 1.5}
        r={tableR - 0.5}
        style="stroke"
        strokeWidth={1.3}
        color="rgba(148, 163, 184, 0.26)"
      />
    </Group>
  );
});



const SkiaBall = React.memo(function SkiaBall({ index, id, ballsSV, pocketDropsSV, font }) {
  const R = TABLE.BALL_RADIUS;
  const isCue = id === 0;
  const isStripe = id >= 9 && id <= 15;
  const color = BALL_COLORS[id] || '#FFFFFF';
  const label = String(id);

  const clipPath = useMemo(() => {
    return Skia.Path.MakeFromSVGString(
      `M ${-R},0 A ${R},${R} 0 1,0 ${R},0 A ${R},${R} 0 1,0 ${-R},0 Z`
    );
  }, [R]);

  const textWidth = useMemo(() => {
    if (!font || isCue) return label.length * 4.2;
    try {
      return font.measureText(label).width;
    } catch {
      return label.length * 4.2;
    }
  }, [font, isCue, label]);

  const opacity = useDerivedValue(() => {
    const list = ballsSV ? ballsSV.value : null;
    const b = list ? list[index] : null;
    if (!b) return 0;
    if (!b.pocketed) return 1;
    const drops = pocketDropsSV ? pocketDropsSV.value : null;
    const d = drops ? drops[index] : null;
    if (!d || !d.active) return 0;
    if (d.progress < 0.65) return 1;
    return Math.max(0, 1 - (d.progress - 0.65) / 0.35);
  });

  const shadowOpacity = useDerivedValue(() => {
    const list = ballsSV ? ballsSV.value : null;
    const b = list ? list[index] : null;
    if (!b || b.pocketed) return 0;
    return 1;
  });

  const shadowTransform = useDerivedValue(() => {
    const list = ballsSV ? ballsSV.value : null;
    const b = list ? list[index] : null;
    if (!b || b.pocketed) return [{ translateX: -400 }, { translateY: -400 }];
    return [{ translateX: b.x }, { translateY: b.y }];
  });

  const ballTransform = useDerivedValue(() => {
    const list = ballsSV ? ballsSV.value : null;
    const b = list ? list[index] : null;
    if (!b) return [{ translateX: -400 }, { translateY: -400 }];

    if (!b.pocketed) {
      return [{ translateX: b.x }, { translateY: b.y }, { scale: 1 }];
    }

    const drops = pocketDropsSV ? pocketDropsSV.value : null;
    const d = drops ? drops[index] : null;
    if (!d || !d.active) return [{ translateX: -400 }, { translateY: -400 }];

    const t = d.progress;
    const ease = t * t * (3 - 2 * t);
    const x = d.startX + (d.pocketX - d.startX) * ease;
    const y = d.startY + (d.pocketY - d.startY) * ease;
    const sc = Math.max(0.42, 1 - 0.55 * t);
    return [{ translateX: x }, { translateY: y }, { scale: sc }];
  });

  const northCapPath = useDerivedValue(() => {
    const list = ballsSV ? ballsSV.value : null;
    const b = list ? list[index] : null;
    if (!isStripe || !b) return Skia.Path.Make();
    return buildPolarCapSkPath(R, b.ux, b.uy, b.uz, 0.72);
  });

  const southCapPath = useDerivedValue(() => {
    const list = ballsSV ? ballsSV.value : null;
    const b = list ? list[index] : null;
    if (!isStripe || !b) return Skia.Path.Make();
    return buildPolarCapSkPath(R, -b.ux, -b.uy, -b.uz, 0.72);
  });

  const badgeOpacity = useDerivedValue(() => {
    const list = ballsSV ? ballsSV.value : null;
    const b = list ? list[index] : null;
    if (!b || b.vz <= 0.04) return 0;
    return Math.min(1, b.vz * 3.0);
  });

  const badgeTransform = useDerivedValue(() => {
    const list = ballsSV ? ballsSV.value : null;
    const b = list ? list[index] : null;
    if (!b || b.vz <= 0.04) return [{ scale: 0 }];

    const nx = b.vx * R;
    const ny = b.vy * R;
    const radialRad = Math.atan2(b.vy, b.vx);
    const digitUpRad = Math.atan2(-b.uy, -b.ux) + Math.PI / 2;
    const foreshorten = Math.max(0.08, b.vz);

    return [
      { translateX: nx },
      { translateY: ny },
      { rotate: radialRad },
      { scaleX: foreshorten },
      { scaleY: 1 },
      { rotate: -radialRad + digitUpRad },
    ];
  });

  return (
    <Group opacity={opacity}>
      <Group transform={shadowTransform} opacity={shadowOpacity}>
        <Circle cx={1.8} cy={2.4} r={R * 1.15}>
          <RadialGradient
            c={vec(1.8, 2.4)}
            r={R * 1.15}
            colors={['rgba(0, 0, 0, 0.34)', 'rgba(0, 0, 0, 0.14)', 'rgba(0, 0, 0, 0.0)']}
            positions={[0, 0.62, 1]}
          />
        </Circle>
        <Circle cx={0.8} cy={1.2} r={R * 0.88} color="rgba(0, 0, 0, 0.24)" />
      </Group>

      <Group transform={ballTransform}>
        <Group clip={clipPath}>
          <Circle cx={0} cy={0} r={R} color={isCue ? '#F8FAFC' : color} />

          {isStripe && (
            <>
              <Path path={northCapPath} color="#F8FAFC" />
              <Path path={southCapPath} color="#F8FAFC" />
            </>
          )}

          {isCue && (
            <Group transform={badgeTransform} opacity={badgeOpacity}>
              <Circle cx={0} cy={0} r={R * 0.22} color="#DC2626" />
              <Circle cx={0} cy={0} r={R * 0.09} color="#FCA5A5" />
            </Group>
          )}

          {!isCue && (
            <Group transform={badgeTransform} opacity={badgeOpacity}>
              <Circle cx={0} cy={0} r={R * 0.42} color="#FFFFFF" />
              {font && (
                <SkiaText x={-textWidth / 2} y={2.6} text={label} font={font} color="#0F172A" />
              )}
            </Group>
          )}

          <Circle cx={0} cy={0} r={R}>
            <RadialGradient
              c={vec(-R * 0.32, -R * 0.36)}
              r={R * 1.35}
              colors={[
                'rgba(255,255,255,0.28)',
                'rgba(255,255,255,0.0)',
                'rgba(0,0,0,0.22)',
                'rgba(0,0,0,0.52)',
              ]}
              positions={[0, 0.38, 0.78, 1]}
            />
          </Circle>

          <Circle cx={-R * 0.34} cy={-R * 0.34} r={R * 0.22} color="rgba(255, 255, 255, 0.50)" />
        </Group>
      </Group>
    </Group>
  );
});

export default function PoolTable({
  balls,
  ballsSV,
  pocketDropsSV,
  aimAngle,
  onChangeAim,
  pullRatio,
  cueStick,
  canInteract,
  ballInHand,
  isBreak,
  activeGroup,
  tapToShoot = false,
  onTapShoot,
  onMoveCueBall,
  scale = 1,
}) {
  const pockets = useMemo(() => getPockets(), []);
  const cueBall = balls.find((b) => b.id === 0);

  const badgeFont = useMemo(() => {
    const families = Platform.select({
      ios: ['Helvetica', 'Arial'],
      default: ['sans-serif', 'Roboto', 'Arial'],
    });
    for (const fontFamily of families) {
      try {
        const f = matchFont({ fontFamily, fontSize: 7.4, fontWeight: 'bold' });
        if (f) return f;
      } catch {}
    }
    return null;
  }, []);

  const stateRef = useRef({
    balls,
    aimAngle,
    canInteract,
    ballInHand,
    isBreak,
    tapToShoot,
    scale,
    onChangeAim,
    onMoveCueBall,
    onTapShoot,
  });

  useEffect(() => {
    stateRef.current = {
      balls,
      aimAngle,
      canInteract,
      ballInHand,
      isBreak,
      tapToShoot,
      scale,
      onChangeAim,
      onMoveCueBall,
      onTapShoot,
    };
  });

  const gestureMetaRef = useRef({
    placingCue: false,
    moved: false,
    startLx: 0,
    startLy: 0,
    startAimAngle: aimAngle,
    startTouchAngle: 0,
  });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => stateRef.current.canInteract,
      onMoveShouldSetPanResponder: () => stateRef.current.canInteract,

      onPanResponderGrant: (evt) => {
        const {
          balls: curBalls,
          ballInHand: bih,
          aimAngle: curAim,
          scale: sc,
        } = stateRef.current;
        const cue = curBalls.find((b) => b.id === 0);
        if (!cue) return;

        const lx = evt.nativeEvent.locationX / sc;
        const ly = evt.nativeEvent.locationY / sc;

        const grabRadius = Math.max(44, 52 / Math.max(sc, 0.5));
        const distToCue = Math.hypot(lx - cue.x, ly - cue.y);

        if (bih && distToCue < grabRadius) {
          gestureMetaRef.current = {
            placingCue: true,
            moved: false,
            startLx: lx,
            startLy: ly,
            startAimAngle: curAim,
            startTouchAngle: 0,
          };
          return;
        }

        const initialTouchAngle = Math.atan2(ly - cue.y, lx - cue.x);
        gestureMetaRef.current = {
          placingCue: false,
          moved: false,
          startLx: lx,
          startLy: ly,
          startAimAngle: curAim,
          startTouchAngle: initialTouchAngle,
        };
      },

      onPanResponderMove: (evt, gestureState) => {
        const {
          balls: curBalls,
          ballInHand: bih,
          isBreak: brk,
          scale: sc,
          onChangeAim: setAim,
          onMoveCueBall: moveCue,
        } = stateRef.current;

        const cue = curBalls.find((b) => b.id === 0);
        if (!cue) return;

        if (Math.hypot(gestureState.dx, gestureState.dy) > 4) {
          gestureMetaRef.current.moved = true;
        }

        const lx = evt.nativeEvent.locationX / sc;
        const ly = evt.nativeEvent.locationY / sc;

        if (gestureMetaRef.current.placingCue && bih) {
          if (isValidCueBallPosition(lx, ly, curBalls, brk)) {
            moveCue(lx, ly);
          }
          return;
        }

        const currentTouchAngle = Math.atan2(ly - cue.y, lx - cue.x);
        const delta = normalizeAngle(currentTouchAngle - gestureMetaRef.current.startTouchAngle);
        setAim(gestureMetaRef.current.startAimAngle + delta);
      },

      onPanResponderRelease: () => {
        const {
          canInteract: active,
          tapToShoot: tapEnabled,
          balls: curBalls,
          onTapShoot: fireTap,
        } = stateRef.current;
        if (!active || !tapEnabled || !fireTap) return;
        if (gestureMetaRef.current.placingCue || gestureMetaRef.current.moved) return;

        const cue = curBalls.find((b) => b.id === 0);
        if (!cue) return;

        const shotAngle = Math.atan2(
          gestureMetaRef.current.startLy - cue.y,
          gestureMetaRef.current.startLx - cue.x
        );
        fireTap(shotAngle);
      },
    })
  ).current;

  const prediction = useMemo(() => {
    if (!canInteract || !cueBall || cueBall.pocketed) return null;
    return computeAimPrediction(balls, aimAngle, cueStick.deflectionLength || 72);
  }, [balls, aimAngle, canInteract, cueBall, cueStick.deflectionLength]);

  const primaryAimSegment = useMemo(() => {
    if (!prediction) return null;
    const R = TABLE.BALL_RADIUS;
    const dx = prediction.ghostX - prediction.startX;
    const dy = prediction.ghostY - prediction.startY;
    const dist = Math.hypot(dx, dy);
    if (dist <= R * 2 + 1) return null;

    const ux = dx / dist;
    const uy = dy / dist;
    return {
      x1: prediction.startX + ux * R,
      y1: prediction.startY + uy * R,
      x2: prediction.ghostX - ux * R,
      y2: prediction.ghostY - uy * R,
    };
  }, [prediction]);

  const isIllegalTarget = useMemo(() => {
    if (!prediction || !prediction.hitBallId || isBreak || !activeGroup) return false;
    const hitGroup = getBallGroup(prediction.hitBallId);
    const remainingMine = getRemainingCount(balls, activeGroup);
    if (remainingMine > 0) return hitGroup !== activeGroup;
    return hitGroup !== 'EIGHT';
  }, [prediction, isBreak, activeGroup, balls]);

  const cueStickCoords = useMemo(() => {
    if (!canInteract || !cueBall || cueBall.pocketed) return null;
    const pullbackOffset = 17 + pullRatio * 56;
    const stickLength = 172;
    const backAngle = aimAngle + Math.PI;

    const tipX = cueBall.x + Math.cos(backAngle) * pullbackOffset;
    const tipY = cueBall.y + Math.sin(backAngle) * pullbackOffset;
    const ferruleX = cueBall.x + Math.cos(backAngle) * (pullbackOffset + 5);
    const ferruleY = cueBall.y + Math.sin(backAngle) * (pullbackOffset + 5);
    const jointX = cueBall.x + Math.cos(backAngle) * (pullbackOffset + stickLength * 0.5);
    const jointY = cueBall.y + Math.sin(backAngle) * (pullbackOffset + stickLength * 0.5);
    const inlayX = cueBall.x + Math.cos(backAngle) * (pullbackOffset + stickLength * 0.68);
    const inlayY = cueBall.y + Math.sin(backAngle) * (pullbackOffset + stickLength * 0.68);
    const buttX = cueBall.x + Math.cos(backAngle) * (pullbackOffset + stickLength);
    const buttY = cueBall.y + Math.sin(backAngle) * (pullbackOffset + stickLength);

    return { tipX, tipY, ferruleX, ferruleY, jointX, jointY, inlayX, inlayY, buttX, buttY };
  }, [canInteract, cueBall, aimAngle, pullRatio]);

  return (
    <View
      style={[
        styles.wrapper,
        { width: TABLE.WIDTH * scale, height: TABLE.HEIGHT * scale },
      ]}
      {...panResponder.panHandlers}
    >
      <Canvas
        style={{
          position: 'absolute',
          left: -CANVAS_PAD * scale,
          top: -CANVAS_PAD * scale,
          width: (TABLE.WIDTH + CANVAS_PAD * 2) * scale,
          height: (TABLE.HEIGHT + CANVAS_PAD * 2) * scale,
        }}
        pointerEvents="none"
      >
        <Group
          transform={[
            { scale },
            { translateX: CANVAS_PAD },
            { translateY: CANVAS_PAD },
          ]}
        >
          <StaticTableLayer pockets={pockets} />

          {balls.map((b, idx) => (
            <SkiaBall
              key={b.id}
              index={idx}
              id={b.id}
              ballsSV={ballsSV}
              pocketDropsSV={pocketDropsSV}
              font={badgeFont}
            />
          ))}

          {prediction && (
            <Group>
              {primaryAimSegment && (
                <Group>
                  <Line
                    p1={vec(primaryAimSegment.x1, primaryAimSegment.y1)}
                    p2={vec(primaryAimSegment.x2, primaryAimSegment.y2)}
                    color="rgba(0,0,0,0.55)"
                    strokeWidth={3.4}
                    strokeCap="round"
                  />
                  <Line
                    p1={vec(primaryAimSegment.x1, primaryAimSegment.y1)}
                    p2={vec(primaryAimSegment.x2, primaryAimSegment.y2)}
                    color="#FFFFFF"
                    strokeWidth={1.9}
                    strokeCap="round"
                  />
                </Group>
              )}

              {prediction.targetStart && prediction.targetEnd && !isIllegalTarget && (
                <Group>
                  <Line
                    p1={vec(prediction.targetStart.x, prediction.targetStart.y)}
                    p2={vec(prediction.targetEnd.x, prediction.targetEnd.y)}
                    color="rgba(0,0,0,0.55)"
                    strokeWidth={3.4}
                    strokeCap="round"
                  />
                  <Line
                    p1={vec(prediction.targetStart.x, prediction.targetStart.y)}
                    p2={vec(prediction.targetEnd.x, prediction.targetEnd.y)}
                    color="#FFFFFF"
                    strokeWidth={1.9}
                    strokeCap="round"
                  />
                </Group>
              )}

              {prediction.cueDeflectStart && prediction.cueDeflectEnd && !isIllegalTarget && (
                <Group>
                  <Line
                    p1={vec(prediction.cueDeflectStart.x, prediction.cueDeflectStart.y)}
                    p2={vec(prediction.cueDeflectEnd.x, prediction.cueDeflectEnd.y)}
                    color="rgba(0,0,0,0.55)"
                    strokeWidth={3.2}
                    strokeCap="round"
                  />
                  <Line
                    p1={vec(prediction.cueDeflectStart.x, prediction.cueDeflectStart.y)}
                    p2={vec(prediction.cueDeflectEnd.x, prediction.cueDeflectEnd.y)}
                    color="#FFFFFF"
                    strokeWidth={1.8}
                    strokeCap="round"
                  />
                </Group>
              )}

              <Circle
                cx={prediction.ghostX}
                cy={prediction.ghostY}
                r={TABLE.BALL_RADIUS}
                color={isIllegalTarget ? 'rgba(239,68,68,0.22)' : 'rgba(255,255,255,0.12)'}
              />
              <Circle
                cx={prediction.ghostX}
                cy={prediction.ghostY}
                r={TABLE.BALL_RADIUS}
                style="stroke"
                strokeWidth={isIllegalTarget ? 2.2 : 1.8}
                color={isIllegalTarget ? '#EF4444' : '#FFFFFF'}
              />
              {isIllegalTarget && (
                <Line
                  p1={vec(prediction.ghostX - 6.5, prediction.ghostY - 6.5)}
                  p2={vec(prediction.ghostX + 6.5, prediction.ghostY + 6.5)}
                  color="#EF4444"
                  strokeWidth={2.2}
                  strokeCap="round"
                />
              )}
            </Group>
          )}

          {cueStickCoords && (
            <Group>
              <Line
                p1={vec(cueStickCoords.tipX + 2, cueStickCoords.tipY + 3)}
                p2={vec(cueStickCoords.buttX + 2, cueStickCoords.buttY + 3)}
                color="rgba(0,0,0,0.38)"
                strokeWidth={5.5}
                strokeCap="round"
              />
              <Line
                p1={vec(cueStickCoords.inlayX, cueStickCoords.inlayY)}
                p2={vec(cueStickCoords.buttX, cueStickCoords.buttY)}
                color={cueStick.buttColor}
                strokeWidth={6.4}
                strokeCap="round"
              />
              <Line
                p1={vec(cueStickCoords.jointX, cueStickCoords.jointY)}
                p2={vec(cueStickCoords.inlayX, cueStickCoords.inlayY)}
                color={cueStick.inlayColor || COLORS.gold}
                strokeWidth={5.6}
              />
              <Line
                p1={vec(cueStickCoords.ferruleX, cueStickCoords.ferruleY)}
                p2={vec(cueStickCoords.jointX, cueStickCoords.jointY)}
                color={cueStick.shaftColor}
                strokeWidth={4.2}
              />
              <Circle cx={cueStickCoords.jointX} cy={cueStickCoords.jointY} r={2.9} color={COLORS.gold} />
              <Line
                p1={vec(cueStickCoords.tipX, cueStickCoords.tipY)}
                p2={vec(cueStickCoords.ferruleX, cueStickCoords.ferruleY)}
                color="#FFFFFF"
                strokeWidth={3.4}
              />
              <Circle cx={cueStickCoords.tipX} cy={cueStickCoords.tipY} r={2.1} color={cueStick.tipColor} />
            </Group>
          )}
        </Group>
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 22,
    zIndex: 5,
    overflow: 'visible',
  },
});