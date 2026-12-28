import React, { useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  BookmarkSimple,
  CaretRight,
  ChartBar,
  ChartLineUp,
  CheckCircle,
  Flask,
  Info,
  Microscope,
  Sliders,
  XCircle,
} from '@phosphor-icons/react';
import {
  BIO_ASSAY_CASES,
  BIO_ASSAY_CATEGORY_LABELS,
  INHIBITION_MODE_META,
  computeApparentKinetics,
  evalLineweaverBurk,
  evalMichaelisMentenVelocity,
  type BarAssayVisualSpec,
  type BioAssayCase,
  type BioAssayCategory,
  type FacsHistogramVisualSpec,
  type FacsQuadrantVisualSpec,
  type InhibitionMode,
  type PcrGelVisualSpec,
  type WesternBlotVisualSpec,
} from '../../data/bioAssayKineticsData';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from '../common/MathText';

type PanelSection = 'kinetics' | 'assays';

// ============================================================================
// Deterministic PRNG for Reproducible FACS Cell-Event Scatter Plots
// ============================================================================

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function nextGaussian(rng: () => number): number {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// ============================================================================
// Section A: Michaelis-Menten & Lineweaver-Burk Pure Responsive SVG Plots
// ============================================================================

interface KineticsPlotsProps {
  vmax: number;
  km: number;
  iOverKi: number;
  mode: InhibitionMode;
}

const MichaelisMentenSvg: React.FC<KineticsPlotsProps> = ({
  vmax,
  km,
  iOverKi,
  mode,
}) => {
  const k = useMemo(
    () => computeApparentKinetics({ vmax, km, iOverKi, mode }),
    [vmax, km, iOverKi, mode]
  );

  const W = 440;
  const H = 278;
  const padL = 50;
  const padR = 20;
  const padT = 22;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const sMax = Math.max(32, Math.ceil(Math.max(km, k.kmApp) * 3.4));
  const vMaxAxis = Math.max(130, Math.ceil(vmax * 1.18));

  const toX = (s: number) => padL + (s / sMax) * plotW;
  const toY = (v: number) => padT + (1 - v / vMaxAxis) * plotH;

  const buildCurvePath = (vMaxCur: number, kmCur: number) => {
    const steps = 80;
    const pts: string[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const s = (i / steps) * sMax;
      const v = evalMichaelisMentenVelocity(s, vMaxCur, kmCur);
      pts.push(`${i === 0 ? 'M' : 'L'} ${toX(s).toFixed(1)} ${toY(v).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const controlPath = buildCurvePath(vmax, km);
  const treatedPath = buildCurvePath(k.vmaxApp, k.kmApp);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(vMaxAxis * r));
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(sMax * r));

  const kmControlClamped = Math.min(km, sMax);
  const kmAppClamped = Math.min(k.kmApp, sMax);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="Michaelis-Menten 双曲线动力学图"
    >
      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        rx={6}
        fill="var(--qh-surface-elevated)"
        stroke="var(--qh-border)"
        strokeWidth={1}
      />

      {/* Horizontal gridlines */}
      {yTicks.map((val) => {
        const py = toY(val);
        return (
          <g key={`y-${val}`}>
            <line
              x1={padL}
              y1={py}
              x2={padL + plotW}
              y2={py}
              stroke="var(--qh-border)"
              strokeOpacity={0.55}
              strokeWidth={1}
            />
            <text
              x={padL - 7}
              y={py + 3.5}
              textAnchor="end"
              fontSize={10}
              fill="var(--qh-ink-muted)"
              className="font-mono-num"
            >
              {val}
            </text>
          </g>
        );
      })}

      {/* Vertical gridlines */}
      {xTicks.map((val) => {
        const px = toX(val);
        return (
          <g key={`x-${val}`}>
            <line
              x1={px}
              y1={padT}
              x2={px}
              y2={padT + plotH}
              stroke="var(--qh-border)"
              strokeOpacity={0.4}
              strokeWidth={1}
            />
            <text
              x={px}
              y={padT + plotH + 14}
              textAnchor="middle"
              fontSize={10}
              fill="var(--qh-ink-muted)"
              className="font-mono-num"
            >
              {val}
            </text>
          </g>
        );
      })}

      {/* Vmax asymptotes */}
      <line
        x1={padL}
        y1={toY(vmax)}
        x2={padL + plotW}
        y2={toY(vmax)}
        stroke="var(--qh-ink-muted)"
        strokeDasharray="4 4"
        strokeWidth={1.1}
        opacity={0.7}
      />
      <text
        x={padL + plotW - 4}
        y={toY(vmax) - 5}
        textAnchor="end"
        fontSize={9.5}
        fill="var(--qh-ink-muted)"
        className="font-mono-num"
      >
        Vmax={vmax.toFixed(0)}
      </text>

      {mode !== 'none' && Math.abs(k.vmaxApp - vmax) > 0.4 && (
        <>
          <line
            x1={padL}
            y1={toY(k.vmaxApp)}
            x2={padL + plotW}
            y2={toY(k.vmaxApp)}
            stroke="var(--qh-accent)"
            strokeDasharray="3 3"
            strokeWidth={1.25}
          />
          <text
            x={padL + plotW - 4}
            y={toY(k.vmaxApp) - 5}
            textAnchor="end"
            fontSize={9.5}
            fontWeight={600}
            fill="var(--qh-accent-ink)"
            className="font-mono-num"
          >
            Vmax&apos;={k.vmaxApp.toFixed(1)}
          </text>
        </>
      )}

      {/* Control hyperbola (dashed) */}
      <path
        d={controlPath}
        fill="none"
        stroke="var(--qh-ink-muted)"
        strokeWidth={2}
        strokeDasharray="6 4"
      />

      {/* Treated hyperbola (emerald solid) */}
      <path
        d={treatedPath}
        fill="none"
        stroke="var(--qh-accent)"
        strokeWidth={2.7}
      />

      {/* Half-maximal velocity guides for Km & Km' */}
      <line
        x1={toX(kmControlClamped)}
        y1={toY(vmax / 2)}
        x2={toX(kmControlClamped)}
        y2={padT + plotH}
        stroke="var(--qh-ink-muted)"
        strokeDasharray="3 3"
        strokeWidth={1}
        opacity={0.75}
      />
      <circle
        cx={toX(kmControlClamped)}
        cy={toY(vmax / 2)}
        r={4}
        fill="var(--qh-surface)"
        stroke="var(--qh-ink-muted)"
        strokeWidth={1.8}
      />

      <line
        x1={toX(kmAppClamped)}
        y1={toY(k.vmaxApp / 2)}
        x2={toX(kmAppClamped)}
        y2={padT + plotH}
        stroke="var(--qh-warn)"
        strokeDasharray="3 3"
        strokeWidth={1.3}
      />
      <circle
        cx={toX(kmAppClamped)}
        cy={toY(k.vmaxApp / 2)}
        r={4.8}
        fill="var(--qh-warn)"
        stroke="var(--qh-surface)"
        strokeWidth={1.6}
      />
      <text
        x={Math.min(padL + plotW - 40, toX(kmAppClamped) + 6)}
        y={toY(k.vmaxApp / 2) + 14}
        fontSize={9.5}
        fontWeight={600}
        fill="var(--qh-warn)"
        className="font-mono-num"
      >
        Km&apos;={k.kmApp.toFixed(2)}
      </text>

      {/* Axis labels */}
      <text
        x={padL + plotW / 2}
        y={H - 6}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
      >
        底物浓度 [S] (mmol/L)
      </text>
      <text
        x={14}
        y={padT + plotH / 2}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
        transform={`rotate(-90 14 ${padT + plotH / 2})`}
      >
        初速率 v
      </text>
    </svg>
  );
};

const LineweaverBurkSvg: React.FC<KineticsPlotsProps> = ({
  vmax,
  km,
  iOverKi,
  mode,
}) => {
  const k = useMemo(
    () => computeApparentKinetics({ vmax, km, iOverKi, mode }),
    [vmax, km, iOverKi, mode]
  );

  const W = 440;
  const H = 278;
  const padL = 50;
  const padR = 18;
  const padT = 22;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  // Dynamic coordinate bounds so negative x-intercepts & y-intercepts stay framed
  const maxNegInvS = Math.max(1 / km, 1 / k.kmApp);
  const xMin = -Math.max(0.35, maxNegInvS * 1.28);
  const xMax = Math.max(0.55, (1 / km) * 1.55);

  const yControlRight = evalLineweaverBurk(xMax, vmax, km);
  const yTreatedRight = evalLineweaverBurk(xMax, k.vmaxApp, k.kmApp);
  const yMax = Math.max(yControlRight, yTreatedRight, k.lbYIntercept * 1.7, 0.06) * 1.12;
  const yMin = -yMax * 0.16;

  const toX = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const toY = (y: number) => padT + ((yMax - y) / (yMax - yMin)) * plotH;

  const xAxisPy = toY(0);
  const yAxisPx = toX(0);

  const ctrlP1 = { x: toX(xMin), y: toY(evalLineweaverBurk(xMin, vmax, km)) };
  const ctrlP2 = { x: toX(xMax), y: toY(evalLineweaverBurk(xMax, vmax, km)) };

  const trtP1 = {
    x: toX(xMin),
    y: toY(evalLineweaverBurk(xMin, k.vmaxApp, k.kmApp)),
  };
  const trtP2 = {
    x: toX(xMax),
    y: toY(evalLineweaverBurk(xMax, k.vmaxApp, k.kmApp)),
  };

  const hasInhibition = mode !== 'none' && iOverKi > 0.001;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="Lineweaver-Burk 双倒数直线动力学图"
    >
      <defs>
        <clipPath id="lb-plot-clip">
          <rect x={padL} y={padT} width={plotW} height={plotH} rx={6} />
        </clipPath>
      </defs>

      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        rx={6}
        fill="var(--qh-surface-elevated)"
        stroke="var(--qh-border)"
        strokeWidth={1}
      />

      {/* Subtle grid */}
      {[0.25, 0.5, 0.75].map((r) => {
        const yv = yMax * r;
        const py = toY(yv);
        return (
          <g key={`lb-y-${r}`}>
            <line
              x1={padL}
              y1={py}
              x2={padL + plotW}
              y2={py}
              stroke="var(--qh-border)"
              strokeOpacity={0.45}
              strokeWidth={1}
            />
            <text
              x={padL - 6}
              y={py + 3.5}
              textAnchor="end"
              fontSize={9.5}
              fill="var(--qh-ink-muted)"
              className="font-mono-num"
            >
              {yv.toFixed(3)}
            </text>
          </g>
        );
      })}

      {/* Origin Axes (x=0 and y=0) */}
      <line
        x1={padL}
        y1={xAxisPy}
        x2={padL + plotW}
        y2={xAxisPy}
        stroke="var(--qh-ink-secondary)"
        strokeWidth={1.35}
      />
      <line
        x1={yAxisPx}
        y1={padT}
        x2={yAxisPx}
        y2={padT + plotH}
        stroke="var(--qh-ink-secondary)"
        strokeWidth={1.35}
      />

      {/* Clipped lines */}
      <g clipPath="url(#lb-plot-clip)">
        {/* Control line (dashed) */}
        <line
          x1={ctrlP1.x}
          y1={ctrlP1.y}
          x2={ctrlP2.x}
          y2={ctrlP2.y}
          stroke="var(--qh-ink-muted)"
          strokeWidth={2}
          strokeDasharray="6 4"
        />

        {/* Treated line (emerald solid) */}
        <line
          x1={trtP1.x}
          y1={trtP1.y}
          x2={trtP2.x}
          y2={trtP2.y}
          stroke="var(--qh-accent)"
          strokeWidth={2.7}
        />
      </g>

      {/* Control intercepts (hollow circles) */}
      <circle
        cx={toX(k.baseXIntercept)}
        cy={xAxisPy}
        r={4}
        fill="var(--qh-surface)"
        stroke="var(--qh-ink-muted)"
        strokeWidth={1.7}
      />
      <circle
        cx={yAxisPx}
        cy={toY(k.baseYIntercept)}
        r={4}
        fill="var(--qh-surface)"
        stroke="var(--qh-ink-muted)"
        strokeWidth={1.7}
      />

      {/* Treated X-intercept (-1/Km') */}
      <circle
        cx={toX(k.lbXIntercept)}
        cy={xAxisPy}
        r={5}
        fill="var(--qh-warn)"
        stroke="var(--qh-surface)"
        strokeWidth={1.6}
      />
      <text
        x={Math.max(padL + 18, toX(k.lbXIntercept) - 10)}
        y={xAxisPy + 16}
        textAnchor="middle"
        fontSize={9.5}
        fontWeight={600}
        fill="var(--qh-warn)"
        className="font-mono-num"
      >
        {k.lbXIntercept.toFixed(2)}
      </text>

      {/* Treated Y-intercept (1/Vmax') */}
      <circle
        cx={yAxisPx}
        cy={toY(k.lbYIntercept)}
        r={5}
        fill="var(--qh-accent)"
        stroke="var(--qh-surface)"
        strokeWidth={1.6}
      />
      <g transform={`translate(${yAxisPx + 14}, ${Math.max(padT + 14, toY(k.lbYIntercept) - 14)})`}>
        <rect
          x={-4}
          y={-11}
          width={92}
          height={15}
          rx={4}
          fill="var(--qh-surface)"
          fillOpacity={0.92}
          stroke="var(--qh-accent-border)"
          strokeWidth={0.8}
        />
        <text
          x={0}
          y={0}
          textAnchor="start"
          fontSize={9.5}
          fontWeight={600}
          fill="var(--qh-accent-ink)"
          className="font-mono-num"
        >
          1/Vmax&apos;={k.lbYIntercept.toFixed(3)}
        </text>
      </g>

      {/* Highlight intersection ring or parallel badge */}
      {hasInhibition && mode === 'competitive' && (
        <g>
          <circle
            cx={yAxisPx}
            cy={toY(k.lbYIntercept)}
            r={10}
            fill="none"
            stroke="var(--qh-danger)"
            strokeWidth={1.8}
            strokeDasharray="3 2"
          />
          <rect
            x={padL + 8}
            y={padT + 8}
            width={118}
            height={22}
            rx={6}
            fill="var(--qh-accent-tint)"
            stroke="var(--qh-accent-border)"
          />
          <text
            x={padL + 16}
            y={padT + 22.5}
            fontSize={10}
            fontWeight={600}
            fill="var(--qh-accent-ink)"
          >
            两线交于 y 轴不动
          </text>
        </g>
      )}

      {hasInhibition && mode === 'noncompetitive' && (
        <g>
          <circle
            cx={toX(k.lbXIntercept)}
            cy={xAxisPy}
            r={10}
            fill="none"
            stroke="var(--qh-danger)"
            strokeWidth={1.8}
            strokeDasharray="3 2"
          />
          <rect
            x={padL + 8}
            y={padT + 8}
            width={126}
            height={22}
            rx={6}
            fill="var(--qh-warn-bg)"
            stroke="var(--qh-warning-border)"
          />
          <text
            x={padL + 16}
            y={padT + 22.5}
            fontSize={10}
            fontWeight={600}
            fill="var(--qh-warn)"
          >
            两线交于负 x 轴不动
          </text>
        </g>
      )}

      {hasInhibition && mode === 'uncompetitive' && (
        <g>
          <rect
            x={padL + 8}
            y={padT + 8}
            width={132}
            height={22}
            rx={6}
            fill="var(--qh-accent-tint)"
            stroke="var(--qh-accent-border)"
          />
          <text
            x={padL + 16}
            y={padT + 22.5}
            fontSize={10}
            fontWeight={600}
            fill="var(--qh-accent-ink)"
          >
            斜率恒定 · 严格平行
          </text>
        </g>
      )}

      {/* Axis labels */}
      <text
        x={padL + plotW / 2}
        y={H - 6}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
      >
        1 / [S] (L/mmol)
      </text>
      <text
        x={14}
        y={padT + plotH / 2}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
        transform={`rotate(-90 14 ${padT + plotH / 2})`}
      >
        1 / v
      </text>
    </svg>
  );
};

// ============================================================================
// Section B: Pure Procedural Vector Scientific SVG Renderers (Zero Images)
// ============================================================================

const WesternBlotSvg: React.FC<{ spec: WesternBlotVisualSpec }> = ({ spec }) => {
  const W = 560;
  const headerH = 34;
  const stripGap = 14;
  const stripH = spec.strips.length === 1 ? 196 : spec.strips.length === 2 ? 96 : 74;
  const H = headerH + spec.strips.length * (stripH + stripGap) + 12;

  const ladderW = 76;
  const rightPad = 128;
  const blotX = ladderW;
  const blotW = W - ladderW - rightPad;
  const laneW = blotW / spec.lanes.length;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="Western Blot 矢量实验图谱"
    >
      <defs>
        <filter id="wb-fuzzy-blur" x="-20%" y="-40%" width="140%" height="180%">
          <feGaussianBlur stdDeviation="1.9" />
        </filter>
        <filter id="wb-soft-blur" x="-10%" y="-25%" width="120%" height="150%">
          <feGaussianBlur stdDeviation="0.65" />
        </filter>
      </defs>

      {/* Lane headers */}
      {spec.lanes.map((lane, i) => {
        const cx = blotX + (i + 0.5) * laneW;
        return (
          <text
            key={lane}
            x={cx}
            y={22}
            textAnchor="middle"
            fontSize={11}
            fontWeight={600}
            fill="var(--qh-ink)"
            className="font-mono-num"
          >
            {lane}
          </text>
        );
      })}
      <text
        x={ladderW - 10}
        y={22}
        textAnchor="end"
        fontSize={10}
        fontWeight={600}
        fill="var(--qh-ink-muted)"
      >
        MW
      </text>

      {spec.strips.map((strip, sIdx) => {
        const sy = headerH + sIdx * (stripH + stripGap);
        const haze = strip.backgroundHaze ?? 0;
        const membraneFill = haze > 0.3 ? '#CFD8D3' : '#F4F7F5';

        return (
          <g key={strip.title}>
            {/* PVDF Membrane Box */}
            <rect
              x={blotX}
              y={sy}
              width={blotW}
              height={stripH}
              rx={6}
              fill={membraneFill}
              stroke="#B5C5BC"
              strokeWidth={1.3}
            />

            {/* Optional high-background blot haze */}
            {haze > 0 && (
              <rect
                x={blotX + 1}
                y={sy + 1}
                width={blotW - 2}
                height={stripH - 2}
                rx={5}
                fill="#4A5A53"
                opacity={haze * 0.42}
              />
            )}

            {/* Optional vertical smear lanes */}
            {(strip.smearLanes ?? []).map((laneIdx) => (
              <rect
                key={`smear-${laneIdx}`}
                x={blotX + laneIdx * laneW + laneW * 0.16}
                y={sy + 4}
                width={laneW * 0.68}
                height={stripH - 8}
                rx={4}
                fill="#2E3D36"
                opacity={0.14}
              />
            ))}

            {/* MW ticks on first strip */}
            {sIdx === 0 &&
              spec.markers.map((m) => {
                const my = sy + 12 + m.yPos * (stripH - 24);
                return (
                  <g key={m.label}>
                    <line
                      x1={blotX - 5}
                      y1={my}
                      x2={blotX}
                      y2={my}
                      stroke="var(--qh-ink-muted)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={blotX - 9}
                      y={my + 3.5}
                      textAnchor="end"
                      fontSize={9.5}
                      fill="var(--qh-ink-muted)"
                      className="font-mono-num"
                    >
                      {m.label}
                    </text>
                  </g>
                );
              })}

            {/* Protein Bands */}
            {strip.bands.map((b, bIdx) => {
              const cx = blotX + (b.laneIndex + 0.5) * laneW;
              const bw = Math.min(laneW * 0.62, 52);
              const bh = b.thickness ?? 7;
              const by = sy + 12 + b.yPos * (stripH - 24) - bh / 2;
              return (
                <rect
                  key={`b-${sIdx}-${bIdx}`}
                  x={cx - bw / 2}
                  y={by}
                  width={bw}
                  height={bh}
                  rx={bh * 0.45}
                  fill="#17241F"
                  opacity={Math.max(0.06, Math.min(0.98, b.intensity))}
                  filter={b.fuzzy ? 'url(#wb-fuzzy-blur)' : 'url(#wb-soft-blur)'}
                />
              );
            })}

            {/* Diagnostic callout inside blot */}
            {strip.callout && (() => {
              const cx = blotX + (strip.callout.laneIndex + 0.5) * laneW;
              const cy = sy + 12 + strip.callout.yPos * (stripH - 24);
              const labelX = Math.max(blotX + 8, Math.min(blotX + blotW - 118, cx - 54));
              const labelY = cy > sy + stripH * 0.55 ? cy - 28 : cy + 12;
              return (
                <g>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={11}
                    fill="none"
                    stroke="#C43131"
                    strokeWidth={1.6}
                    strokeDasharray="3 2"
                  />
                  <rect
                    x={labelX}
                    y={labelY}
                    width={112}
                    height={19}
                    rx={5}
                    fill="#FCECEC"
                    stroke="#F3BEBE"
                  />
                  <text
                    x={labelX + 56}
                    y={labelY + 13}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="#B32626"
                  >
                    {strip.callout.label}
                  </text>
                </g>
              );
            })()}

            {/* Strip label on right */}
            <text
              x={blotX + blotW + 10}
              y={sy + stripH / 2 - 2}
              fontSize={11}
              fontWeight={600}
              fill="var(--qh-ink)"
            >
              {strip.title}
            </text>
            <text
              x={blotX + blotW + 10}
              y={sy + stripH / 2 + 13}
              fontSize={10}
              fill="var(--qh-ink-muted)"
              className="font-mono-num"
            >
              {strip.mwLabel}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const PcrGelSvg: React.FC<{ spec: PcrGelVisualSpec }> = ({ spec }) => {
  const W = 560;
  const H = 266;
  const padL = 72;
  const padR = 24;
  const padT = 34;
  const padB = 18;
  const gelW = W - padL - padR;
  const gelH = H - padT - padB;
  const laneW = gelW / spec.lanes.length;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="PCR 琼脂糖凝胶电泳矢量图谱"
    >
      <defs>
        <filter id="gel-glow" x="-25%" y="-60%" width="150%" height="220%">
          <feGaussianBlur stdDeviation="1.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="gel-fuzzy" x="-30%" y="-80%" width="160%" height="260%">
          <feGaussianBlur stdDeviation="2.8" />
        </filter>
      </defs>

      {/* Dark UV transilluminator agarose gel tray */}
      <rect
        x={padL}
        y={padT}
        width={gelW}
        height={gelH}
        rx={10}
        fill="#0D1914"
        stroke="#274237"
        strokeWidth={1.6}
      />

      {/* Lane headers */}
      {spec.lanes.map((lane, idx) => {
        const cx = padL + (idx + 0.5) * laneW;
        return (
          <g key={lane}>
            <text
              x={cx}
              y={22}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--qh-ink)"
              className="font-mono-num"
            >
              {lane}
            </text>
            {/* Loading Well */}
            <rect
              x={cx - laneW * 0.28}
              y={padT + 8}
              width={laneW * 0.56}
              height={6}
              rx={2}
              fill="#1E342B"
              stroke="#345648"
              strokeWidth={0.9}
            />
          </g>
        );
      })}

      {/* DNA Ladder (Lane 0) */}
      <text
        x={padL - 10}
        y={22}
        textAnchor="end"
        fontSize={10}
        fontWeight={600}
        fill="var(--qh-ink-muted)"
      >
        bp
      </text>
      {spec.ladder.map((step) => {
        const y = padT + 22 + step.yPos * (gelH - 34);
        const cx = padL + 0.5 * laneW;
        const bw = laneW * 0.52;
        return (
          <g key={step.bpLabel}>
            <text
              x={padL - 9}
              y={y + 3.5}
              textAnchor="end"
              fontSize={9.5}
              fill="var(--qh-ink-muted)"
              className="font-mono-num"
            >
              {step.bpLabel}
            </text>
            <line
              x1={padL - 4}
              y1={y}
              x2={padL}
              y2={y}
              stroke="var(--qh-ink-muted)"
              strokeWidth={1}
            />
            <rect
              x={cx - bw / 2}
              y={y - (step.bright ? 3 : 2)}
              width={bw}
              height={step.bright ? 6 : 4}
              rx={2}
              fill={step.bright ? '#7CF0C2' : '#4BC798'}
              opacity={step.bright ? 0.95 : 0.72}
              filter="url(#gel-glow)"
            />
          </g>
        );
      })}

      {/* Sample Bands */}
      {spec.bands.map((band, bIdx) => {
        const cx = padL + (band.laneIndex + 0.5) * laneW;
        const y = padT + 22 + band.yPos * (gelH - 34);
        const bw = laneW * (band.fuzzy ? 0.62 : 0.54);
        const bh = band.thickness ?? 6;
        return (
          <rect
            key={`gb-${bIdx}`}
            x={cx - bw / 2}
            y={y - bh / 2}
            width={bw}
            height={bh}
            rx={band.fuzzy ? bh * 0.5 : 2.5}
            fill={band.fuzzy ? '#9BF6D1' : '#5BE2AE'}
            opacity={band.intensity}
            filter={band.fuzzy ? 'url(#gel-fuzzy)' : 'url(#gel-glow)'}
          />
        );
      })}

      {/* Diagnostic Callout */}
      {spec.callout && (() => {
        const cx = padL + (spec.callout.laneIndex + 0.5) * laneW;
        const cy = padT + 22 + spec.callout.yPos * (gelH - 34);
        const pillW = 136;
        const px = Math.max(padL + 10, Math.min(padL + gelW - pillW - 8, cx - pillW / 2));
        const py = cy > padT + gelH * 0.7 ? cy - 34 : cy + 14;
        return (
          <g>
            <circle
              cx={cx}
              cy={cy}
              r={12}
              fill="none"
              stroke="#E8A845"
              strokeWidth={1.8}
              strokeDasharray="3 2"
            />
            <rect
              x={px}
              y={py}
              width={pillW}
              height={21}
              rx={6}
              fill="#1E2F28"
              stroke="#E8A845"
              strokeWidth={1.1}
            />
            <text
              x={px + pillW / 2}
              y={py + 14}
              textAnchor="middle"
              fontSize={10}
              fontWeight={600}
              fill="#F5C773"
            >
              {spec.callout.label}
            </text>
          </g>
        );
      })()}
    </svg>
  );
};

const BarAssaySvg: React.FC<{ spec: BarAssayVisualSpec }> = ({ spec }) => {
  const W = 560;
  const H = 278;
  const padL = 56;
  const padR = 20;
  const padT = 36;
  const padB = 54;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toY = (val: number) => padT + (1 - val / spec.yMax) * plotH;
  const groupW = plotW / spec.groups.length;

  const toneFill = (tone: 'primary' | 'control' | 'warn' | 'danger') => {
    switch (tone) {
      case 'primary':
        return 'var(--qh-accent)';
      case 'warn':
        return 'var(--qh-warn)';
      case 'danger':
        return 'var(--qh-danger)';
      default:
        return 'var(--qh-ink-muted)';
    }
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Number((spec.yMax * r).toFixed(1)));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="定量柱状图矢量实验图谱"
    >
      {/* Legend top bar */}
      <g>
        {spec.legend.map((item, idx) => {
          const lx = padL + idx * 165;
          return (
            <g key={item.label}>
              <rect
                x={lx}
                y={10}
                width={10}
                height={10}
                rx={2.5}
                fill={toneFill(item.tone)}
              />
              <text
                x={lx + 15}
                y={18.5}
                fontSize={10}
                fontWeight={500}
                fill="var(--qh-ink-secondary)"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </g>

      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        rx={6}
        fill="var(--qh-surface-elevated)"
        stroke="var(--qh-border)"
      />

      {yTicks.map((tv) => {
        const py = toY(tv);
        return (
          <g key={`by-${tv}`}>
            <line
              x1={padL}
              y1={py}
              x2={padL + plotW}
              y2={py}
              stroke="var(--qh-border)"
              strokeOpacity={0.5}
            />
            <text
              x={padL - 8}
              y={py + 3.5}
              textAnchor="end"
              fontSize={10}
              fill="var(--qh-ink-muted)"
              className="font-mono-num"
            >
              {tv}
            </text>
          </g>
        );
      })}

      {/* Grouped Bars with SD error bars & replicate dots */}
      {spec.groups.map((grp, gIdx) => {
        const gxCenter = padL + (gIdx + 0.5) * groupW;
        const barCount = grp.bars.length;
        const barW = barCount === 1 ? Math.min(48, groupW * 0.42) : Math.min(34, (groupW * 0.64) / barCount);
        const gap = barCount > 1 ? 8 : 0;
        const totalBarsW = barCount * barW + (barCount - 1) * gap;
        const startX = gxCenter - totalBarsW / 2;

        const maxValInGrp = Math.max(...grp.bars.map((b) => b.value + b.sd));

        return (
          <g key={grp.label}>
            {grp.bars.map((bar, bIdx) => {
              const bx = startX + bIdx * (barW + gap);
              const by = toY(bar.value);
              const bh = Math.max(2, padT + plotH - by);
              const errTop = toY(Math.min(spec.yMax, bar.value + bar.sd));
              const errBot = toY(Math.max(0, bar.value - bar.sd));
              const cx = bx + barW / 2;
              const repOffsets = [-0.55, 0.1, 0.5];

              return (
                <g key={`${grp.label}-${bar.seriesName}-${bIdx}`}>
                  <rect
                    x={bx}
                    y={by}
                    width={barW}
                    height={bh}
                    rx={4}
                    fill={toneFill(bar.tone)}
                    opacity={bar.tone === 'control' ? 0.5 : 0.88}
                  />
                  {/* Error bar */}
                  <line
                    x1={cx}
                    y1={errTop}
                    x2={cx}
                    y2={errBot}
                    stroke="var(--qh-ink)"
                    strokeWidth={1.3}
                  />
                  <line
                    x1={cx - 5}
                    y1={errTop}
                    x2={cx + 5}
                    y2={errTop}
                    stroke="var(--qh-ink)"
                    strokeWidth={1.3}
                  />
                  {/* 3 biological replicate dots */}
                  {repOffsets.map((off, rIdx) => (
                    <circle
                      key={`rep-${rIdx}`}
                      cx={cx + (rIdx - 1) * 5.5}
                      cy={toY(Math.max(0.08, bar.value + off * bar.sd))}
                      r={2.2}
                      fill="var(--qh-surface)"
                      stroke="var(--qh-ink)"
                      strokeWidth={1}
                    />
                  ))}
                  {/* Value label */}
                  <text
                    x={cx}
                    y={errTop - 5}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="var(--qh-ink)"
                    className="font-mono-num"
                  >
                    {bar.value.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {grp.significance && (
              <text
                x={gxCenter}
                y={Math.max(padT + 12, toY(maxValInGrp) - 18)}
                textAnchor="middle"
                fontSize={10}
                fontWeight={700}
                fill="var(--qh-accent-ink)"
              >
                {grp.significance}
              </text>
            )}

            {/* Multi-line group label */}
            {grp.label.split('\n').map((line, lIdx) => (
              <text
                key={`${grp.label}-l-${lIdx}`}
                x={gxCenter}
                y={padT + plotH + 16 + lIdx * 13}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={500}
                fill="var(--qh-ink-secondary)"
              >
                {line}
              </text>
            ))}
          </g>
        );
      })}

      {/* Y-Axis title */}
      <text
        x={15}
        y={padT + plotH / 2}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
        transform={`rotate(-90 15 ${padT + plotH / 2})`}
      >
        {spec.yAxisLabel}
      </text>
    </svg>
  );
};

const FacsHistogramSvg: React.FC<{ spec: FacsHistogramVisualSpec }> = ({
  spec,
}) => {
  const W = 560;
  const H = 264;
  const padL = 52;
  const padR = 20;
  const padT = 36;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const evalProfile = (
    xNorm: number,
    peaks: { g1: number; s: number; g2m: number }
  ) => {
    const g1 = peaks.g1 * Math.exp(-Math.pow((xNorm - 0.32) / 0.055, 2));
    const s = peaks.s * Math.exp(-Math.pow((xNorm - 0.5) / 0.12, 2));
    const g2m = peaks.g2m * Math.exp(-Math.pow((xNorm - 0.68) / 0.06, 2));
    return Math.min(1.02, g1 + s + g2m);
  };

  const toX = (u: number) => padL + u * plotW;
  const toY = (v: number) => padT + (1 - v / 1.08) * plotH;

  const buildPath = (
    peaks: { g1: number; s: number; g2m: number },
    closed: boolean
  ) => {
    const steps = 120;
    const pts: string[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const y = evalProfile(u, peaks);
      pts.push(`${i === 0 ? 'M' : 'L'} ${toX(u).toFixed(1)} ${toY(y).toFixed(1)}`);
    }
    if (closed) {
      pts.push(`L ${toX(1).toFixed(1)} ${toY(0).toFixed(1)}`);
      pts.push(`L ${toX(0).toFixed(1)} ${toY(0).toFixed(1)} Z`);
    }
    return pts.join(' ');
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="流式细胞术 DNA 含量直方图"
    >
      {/* Legend strip */}
      <line
        x1={padL}
        y1={16}
        x2={padL + 22}
        y2={16}
        stroke="var(--qh-ink-muted)"
        strokeWidth={2}
        strokeDasharray="5 3"
      />
      <text x={padL + 28} y={20} fontSize={10} fill="var(--qh-ink-secondary)">
        DMSO 对照 (G1 {spec.controlStats.g1Pct} / G2-M {spec.controlStats.g2mPct})
      </text>

      <rect
        x={padL + 236}
        y={11}
        width={14}
        height={10}
        rx={2.5}
        fill="var(--qh-accent)"
      />
      <text
        x={padL + 256}
        y={20}
        fontSize={10}
        fontWeight={600}
        fill="var(--qh-accent-ink)"
      >
        {spec.treatedLabel} (G1 {spec.treatedStats.g1Pct} / G2-M {spec.treatedStats.g2mPct})
      </text>

      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        rx={6}
        fill="var(--qh-surface-elevated)"
        stroke="var(--qh-border)"
      />

      {/* Phase vertical guide lines */}
      {[
        { u: 0.32, label: '2N (G0/G1)' },
        { u: 0.5, label: 'S 期' },
        { u: 0.68, label: '4N (G2/M)' },
      ].map((m) => (
        <g key={m.label}>
          <line
            x1={toX(m.u)}
            y1={padT}
            x2={toX(m.u)}
            y2={padT + plotH}
            stroke="var(--qh-border)"
            strokeDasharray="3 3"
          />
          <text
            x={toX(m.u)}
            y={padT + plotH + 15}
            textAnchor="middle"
            fontSize={10}
            fontWeight={600}
            fill="var(--qh-ink-secondary)"
            className="font-mono-num"
          >
            {m.label}
          </text>
        </g>
      ))}

      {/* Treated filled curve */}
      <path
        d={buildPath(spec.treatedPeaks, true)}
        fill="var(--qh-accent)"
        fillOpacity={0.24}
      />
      <path
        d={buildPath(spec.treatedPeaks, false)}
        fill="none"
        stroke="var(--qh-accent)"
        strokeWidth={2.5}
      />

      {/* Control dashed outline */}
      <path
        d={buildPath(spec.controlPeaks, false)}
        fill="none"
        stroke="var(--qh-ink-muted)"
        strokeWidth={2}
        strokeDasharray="6 4"
      />

      {/* Peak badge on 4N */}
      <rect
        x={toX(0.68) + 14}
        y={padT + 14}
        width={118}
        height={24}
        rx={6}
        fill="var(--qh-accent-tint)"
        stroke="var(--qh-accent-border)"
      />
      <text
        x={toX(0.68) + 73}
        y={padT + 30}
        textAnchor="middle"
        fontSize={10}
        fontWeight={700}
        fill="var(--qh-accent-ink)"
        className="font-mono-num"
      >
        4N 峰飙升至 {spec.treatedStats.g2mPct}
      </text>

      {/* Axis labels */}
      <text
        x={padL + plotW / 2}
        y={H - 6}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
      >
        {spec.xAxisLabel}
      </text>
      <text
        x={16}
        y={padT + plotH / 2}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
        transform={`rotate(-90 16 ${padT + plotH / 2})`}
      >
        {spec.yAxisLabel}
      </text>
    </svg>
  );
};

const FacsQuadrantSvg: React.FC<{ spec: FacsQuadrantVisualSpec }> = ({
  spec,
}) => {
  const W = 560;
  const H = 296;
  const plotSize = 228;
  const padL = (W - plotSize) / 2;
  const padT = 18;

  const dots = useMemo(() => {
    const rng = mulberry32(spec.seed);
    const out: Array<{ x: number; y: number; tone: string }> = [];
    const toneColor: Record<string, string> = {
      live: 'var(--qh-accent)',
      early: 'var(--qh-warn)',
      late: '#D95F2B',
      necrotic: 'var(--qh-danger)',
    };
    for (const cluster of spec.clusters) {
      for (let i = 0; i < cluster.count; i += 1) {
        const nx = Math.max(
          0.03,
          Math.min(0.97, cluster.cx + nextGaussian(rng) * cluster.sx)
        );
        const ny = Math.max(
          0.03,
          Math.min(0.97, cluster.cy + nextGaussian(rng) * cluster.sy)
        );
        out.push({
          x: padL + nx * plotSize,
          y: padT + (1 - ny) * plotSize,
          tone: toneColor[cluster.tone],
        });
      }
    }
    return out;
  }, [spec, padL, padT, plotSize]);

  const midX = padL + plotSize * 0.5;
  const midY = padT + plotSize * 0.5;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="流式细胞术 Annexin V-FITC 与 PI 四象限散点图"
    >
      <rect
        x={padL}
        y={padT}
        width={plotSize}
        height={plotSize}
        rx={6}
        fill="var(--qh-surface-elevated)"
        stroke="var(--qh-border-strong)"
        strokeWidth={1.3}
      />

      {/* Quadrant Crosshairs */}
      <line
        x1={midX}
        y1={padT}
        x2={midX}
        y2={padT + plotSize}
        stroke="var(--qh-ink-muted)"
        strokeDasharray="4 3"
        strokeWidth={1.2}
      />
      <line
        x1={padL}
        y1={midY}
        x2={padL + plotSize}
        y2={midY}
        stroke="var(--qh-ink-muted)"
        strokeDasharray="4 3"
        strokeWidth={1.2}
      />

      {/* Cell event scatter cloud */}
      {dots.map((d, idx) => (
        <circle
          key={idx}
          cx={d.x}
          cy={d.y}
          r={2.4}
          fill={d.tone}
          opacity={0.72}
        />
      ))}

      {/* Quadrant Callout Labels (outside left/right margins for 0 overlap) */}
      {/* Q1 Top-Left */}
      <g>
        <rect
          x={12}
          y={padT + 14}
          width={140}
          height={44}
          rx={8}
          fill="var(--qh-danger-bg)"
          stroke="var(--qh-danger-border)"
        />
        <text
          x={22}
          y={padT + 31}
          fontSize={11}
          fontWeight={700}
          fill="var(--qh-danger)"
          className="font-mono-num"
        >
          {spec.quadrantLabels.q1.code}: {spec.quadrantLabels.q1.pct}
        </text>
        <text x={22} y={padT + 47} fontSize={9.5} fill="var(--qh-ink-secondary)">
          {spec.quadrantLabels.q1.desc}
        </text>
      </g>

      {/* Q4 Bottom-Left */}
      <g>
        <rect
          x={12}
          y={padT + plotSize - 58}
          width={140}
          height={44}
          rx={8}
          fill="var(--qh-accent-tint)"
          stroke="var(--qh-accent-border)"
        />
        <text
          x={22}
          y={padT + plotSize - 41}
          fontSize={11}
          fontWeight={700}
          fill="var(--qh-accent-ink)"
          className="font-mono-num"
        >
          {spec.quadrantLabels.q4.code}: {spec.quadrantLabels.q4.pct}
        </text>
        <text
          x={22}
          y={padT + plotSize - 25}
          fontSize={9.5}
          fill="var(--qh-ink-secondary)"
        >
          {spec.quadrantLabels.q4.desc}
        </text>
      </g>

      {/* Q2 Top-Right */}
      <g>
        <rect
          x={padL + plotSize + 14}
          y={padT + 14}
          width={140}
          height={44}
          rx={8}
          fill="var(--qh-surface-subtle)"
          stroke="var(--qh-border-strong)"
        />
        <text
          x={padL + plotSize + 24}
          y={padT + 31}
          fontSize={11}
          fontWeight={700}
          fill="var(--qh-ink)"
          className="font-mono-num"
        >
          {spec.quadrantLabels.q2.code}: {spec.quadrantLabels.q2.pct}
        </text>
        <text
          x={padL + plotSize + 24}
          y={padT + 47}
          fontSize={9.5}
          fill="var(--qh-ink-secondary)"
        >
          {spec.quadrantLabels.q2.desc}
        </text>
      </g>

      {/* Q3 Bottom-Right */}
      <g>
        <rect
          x={padL + plotSize + 14}
          y={padT + plotSize - 58}
          width={140}
          height={44}
          rx={8}
          fill="var(--qh-warn-bg)"
          stroke="var(--qh-warning-border)"
        />
        <text
          x={padL + plotSize + 24}
          y={padT + plotSize - 41}
          fontSize={11}
          fontWeight={700}
          fill="var(--qh-warn)"
          className="font-mono-num"
        >
          {spec.quadrantLabels.q3.code}: {spec.quadrantLabels.q3.pct}
        </text>
        <text
          x={padL + plotSize + 24}
          y={padT + plotSize - 25}
          fontSize={9.5}
          fill="var(--qh-ink-secondary)"
        >
          {spec.quadrantLabels.q3.desc}
        </text>
      </g>

      {/* Axis labels */}
      <text
        x={padL + plotSize / 2}
        y={padT + plotSize + 26}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
      >
        {spec.xAxisLabel}
      </text>
      <text
        x={padL - 12}
        y={padT + plotSize / 2}
        textAnchor="middle"
        fontSize={10}
        fontWeight={600}
        fill="var(--qh-ink-secondary)"
        transform={`rotate(-90 ${padL - 12} ${padT + plotSize / 2})`}
      >
        {spec.yAxisLabel}
      </text>
    </svg>
  );
};

const BioAssayFigureSvg: React.FC<{ assayCase: BioAssayCase }> = ({
  assayCase,
}) => {
  const { visualSpec } = assayCase;
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3">
        {visualSpec.kind === 'western_blot' && (
          <WesternBlotSvg spec={visualSpec} />
        )}
        {visualSpec.kind === 'pcr_gel' && <PcrGelSvg spec={visualSpec} />}
        {visualSpec.kind === 'bar_assay' && <BarAssaySvg spec={visualSpec} />}
        {visualSpec.kind === 'facs_histogram' && (
          <FacsHistogramSvg spec={visualSpec} />
        )}
        {visualSpec.kind === 'facs_quadrant' && (
          <FacsQuadrantSvg spec={visualSpec} />
        )}
      </div>

      {visualSpec.kind === 'bar_assay' && visualSpec.noteBadge && (
        <div className="rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)]/75 px-3 py-1.5 text-xs font-medium text-[var(--qh-warn)]">
          {visualSpec.noteBadge}
        </div>
      )}

      <p className="text-xs leading-relaxed text-[var(--qh-ink-muted)]">
        <MathText text={visualSpec.caption} />
      </p>
    </div>
  );
};

// ============================================================================
// Main Lab Component: Enzyme Kinetics + 12 Assay Troubleshooting Cabin
// ============================================================================

export const BioAssayKineticsLab: React.FC = () => {
  const { saveAiSnippetToFlashcard } = useStudyStore();

  const [section, setSection] = useState<PanelSection>('kinetics');

  // Section A: Enzyme Kinetics state
  const [inhibitionMode, setInhibitionMode] =
    useState<InhibitionMode>('competitive');
  const [vmax, setVmax] = useState<number>(80);
  const [km, setKm] = useState<number>(4.0);
  const [iOverKi, setIOverKi] = useState<number>(1.5);
  const [savedKineticsModes, setSavedKineticsModes] = useState<
    Record<string, boolean>
  >({});

  // Section B: 12 Assay Troubleshooting state
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | BioAssayCategory
  >('all');
  const [activeCaseId, setActiveCaseId] = useState<string>(
    BIO_ASSAY_CASES[0].id
  );
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, number>
  >({});
  const [savedAssayCards, setSavedAssayCards] = useState<
    Record<string, boolean>
  >({});

  const kinetics = useMemo(
    () =>
      computeApparentKinetics({
        vmax,
        km,
        iOverKi,
        mode: inhibitionMode,
      }),
    [vmax, km, iOverKi, inhibitionMode]
  );

  const activeModeMeta = INHIBITION_MODE_META[inhibitionMode];

  const filteredCases = useMemo(() => {
    if (categoryFilter === 'all') return BIO_ASSAY_CASES;
    return BIO_ASSAY_CASES.filter((c) => c.category === categoryFilter);
  }, [categoryFilter]);

  const activeCase = useMemo(
    () =>
      filteredCases.find((c) => c.id === activeCaseId) ??
      filteredCases[0] ??
      BIO_ASSAY_CASES[0],
    [filteredCases, activeCaseId]
  );

  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = BIO_ASSAY_CASES.filter(
    (c) => selectedAnswers[c.id] === c.correctIndex
  ).length;

  const currentAnswer = selectedAnswers[activeCase.id];
  const isAnswered = currentAnswer !== undefined;
  const isCorrect = isAnswered && currentAnswer === activeCase.correctIndex;

  const handleSelectInhibitionMode = (nextMode: InhibitionMode) => {
    setInhibitionMode(nextMode);
    if (nextMode !== 'none' && iOverKi < 0.2) {
      setIOverKi(1.5);
    }
  };

  const handleSaveKineticsCard = () => {
    saveAiSnippetToFlashcard({
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-2',
      front: activeModeMeta.flashcardFront,
      back: activeModeMeta.flashcardBack,
      latex: activeModeMeta.flashcardLatex,
      deck: 'bio_term',
    });
    setSavedKineticsModes((prev) => ({ ...prev, [inhibitionMode]: true }));
  };

  const handleSaveAssayCard = (assayCase: BioAssayCase) => {
    saveAiSnippetToFlashcard({
      courseId: 'course-nju-bio',
      nodeId: assayCase.linkedNodeId,
      front: assayCase.flashcardFront,
      back: assayCase.flashcardBack,
      latex: assayCase.flashcardLatex,
      deck: 'bio_term',
    });
    setSavedAssayCards((prev) => ({ ...prev, [assayCase.id]: true }));
  };

  const handleNextCase = () => {
    const idx = filteredCases.findIndex((c) => c.id === activeCase.id);
    if (idx >= 0 && idx + 1 < filteredCases.length) {
      setActiveCaseId(filteredCases[idx + 1].id);
    } else if (filteredCases.length > 0) {
      setActiveCaseId(filteredCases[0].id);
    }
  };

  return (
    <div className="space-y-4" data-bio-assay-kinetics-lab="true">
      {/* Top Section Switcher */}
      <div className="qh-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
              <Flask size={14} weight="duotone" />
              <span>南大生化酶动力学 &amp; 实验图谱故障判读</span>
            </span>
            <span className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
              图谱判读进度 {answeredCount}/{BIO_ASSAY_CASES.length}
              {answeredCount > 0 ? ` · 正确 ${correctCount} 题` : ''}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="生物酶动力学与实验图谱板块切换"
            className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'kinetics'}
              data-assay-section="kinetics"
              onClick={() => setSection('kinetics')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                section === 'kinetics'
                  ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <ChartLineUp size={14} weight="duotone" />
              <span>板块 A · 米氏方程与双倒数实验室</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'assays'}
              data-assay-section="assays"
              onClick={() => setSection('assays')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                section === 'assays'
                  ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <Microscope size={14} weight="duotone" />
              <span>板块 B · 12 组实验图谱故障判读舱</span>
            </button>
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* SECTION A: Enzyme Kinetics Interactive Lab                           */}
      {/* ==================================================================== */}
      {section === 'kinetics' && (
        <div className="space-y-4" data-kinetics-panel="true">
          {/* Inhibition Mode Selector & Sliders */}
          <div className="qh-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--qh-ink)]">
                <Sliders size={16} weight="duotone" className="text-[var(--qh-accent)]" />
                <span>抑制类型切换与动力学参数调节</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInhibitionMode('competitive');
                  setVmax(80);
                  setKm(4.0);
                  setIOverKi(1.5);
                }}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-ink)]"
              >
                <ArrowCounterClockwise size={13} weight="bold" />
                <span>恢复默认参数</span>
              </button>
            </div>

            {/* 4 Inhibition Mode Pills */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  'none',
                  'competitive',
                  'noncompetitive',
                  'uncompetitive',
                ] as InhibitionMode[]
              ).map((mId) => {
                const meta = INHIBITION_MODE_META[mId];
                const active = inhibitionMode === mId;
                return (
                  <button
                    key={mId}
                    type="button"
                    data-kinetics-mode={mId}
                    onClick={() => handleSelectInhibitionMode(mId)}
                    className={`rounded-[10px] border px-3 py-2 text-left transition ${
                      active
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{meta.name}</div>
                    <div className="mt-0.5 text-[11px] opacity-85">
                      <MathText text={meta.kmTrend} />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 3 Parameter Sliders */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--qh-ink)]">
                    <MathText text="最大反应速率 $V_{\max}$" />
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                    {vmax.toFixed(0)} μmol/(L·min)
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="最大反应速率 Vmax"
                  min={20}
                  max={120}
                  step={5}
                  value={vmax}
                  onChange={(e) => setVmax(Number(e.target.value))}
                  className="qh-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--qh-ink)]">
                    <MathText text="米氏常数 $K_m$" />
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                    {km.toFixed(1)} mmol/L
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="米氏常数 Km"
                  min={1.0}
                  max={12.0}
                  step={0.5}
                  value={km}
                  onChange={(e) => setKm(Number(e.target.value))}
                  className="qh-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--qh-ink)]">
                    <MathText text="抑制剂相对浓度 $[I]/K_i$" />
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--qh-warn)]">
                    {inhibitionMode === 'none'
                      ? '0.0 (无抑制)'
                      : `${iOverKi.toFixed(1)} (α=${kinetics.alpha.toFixed(1)})`}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="抑制剂相对浓度 I/Ki"
                  min={0}
                  max={4.0}
                  step={0.1}
                  value={iOverKi}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setIOverKi(next);
                    if (inhibitionMode === 'none' && next > 0) {
                      setInhibitionMode('competitive');
                    }
                  }}
                  className="qh-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Dual Linked Responsive SVG Plots */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="qh-card min-w-0 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[var(--qh-ink)]">
                  Michaelis-Menten 双曲线
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[var(--qh-ink-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[var(--qh-ink-muted)]" />
                    <span>无抑制对照</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--qh-accent-ink)]">
                    <span className="inline-block h-0.5 w-4 bg-[var(--qh-accent)]" />
                    <span>当前实验组</span>
                  </span>
                </div>
              </div>
              <MichaelisMentenSvg
                vmax={vmax}
                km={km}
                iOverKi={iOverKi}
                mode={inhibitionMode}
              />
            </div>

            <div className="qh-card min-w-0 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[var(--qh-ink)]">
                  Lineweaver-Burk 双倒数直线
                </div>
                <div className="text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                  <MathText text="实时高亮 $-1/K_m^{\text{app}}$ 与 $1/V_{\max}^{\text{app}}$ 截距漂移" />
                </div>
              </div>
              <LineweaverBurkSvg
                vmax={vmax}
                km={km}
                iOverKi={iOverKi}
                mode={inhibitionMode}
              />
            </div>
          </div>

          {/* 4-Card Live Intercept & Parameter Readout */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="qh-card p-3">
              <div className="text-[11px] text-[var(--qh-ink-muted)]">
                <MathText text="表观最大速率 $V_{\max}^{\text{app}}$" />
              </div>
              <div className="font-mono-num mt-1 text-lg font-bold text-[var(--qh-accent-ink)]">
                {kinetics.vmaxApp.toFixed(2)}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--qh-ink-secondary)]">
                <MathText text={activeModeMeta.vmaxTrend} />
              </div>
            </div>

            <div className="qh-card p-3">
              <div className="text-[11px] text-[var(--qh-ink-muted)]">
                <MathText text="表观米氏常数 $K_m^{\text{app}}$" />
              </div>
              <div className="font-mono-num mt-1 text-lg font-bold text-[var(--qh-warn)]">
                {kinetics.kmApp.toFixed(2)}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--qh-ink-secondary)]">
                <MathText text={activeModeMeta.kmTrend} />
              </div>
            </div>

            <div className="qh-card p-3">
              <div className="text-[11px] text-[var(--qh-ink-muted)]">
                <MathText text="横轴截距 $-1/K_m^{\text{app}}$" />
              </div>
              <div className="font-mono-num mt-1 text-lg font-bold text-[var(--qh-ink)]">
                {kinetics.lbXIntercept.toFixed(3)}
              </div>
              <div className="font-mono-num mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">
                对照基准 {kinetics.baseXIntercept.toFixed(3)}
              </div>
            </div>

            <div className="qh-card p-3">
              <div className="text-[11px] text-[var(--qh-ink-muted)]">
                <MathText text="纵轴截距 $1/V_{\max}^{\text{app}}$ &amp; 斜率" />
              </div>
              <div className="font-mono-num mt-1 text-lg font-bold text-[var(--qh-ink)]">
                {kinetics.lbYIntercept.toFixed(4)}
              </div>
              <div className="font-mono-num mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">
                斜率 {kinetics.lbSlope.toFixed(4)} (基准 {kinetics.baseSlope.toFixed(4)})
              </div>
            </div>
          </div>

          {/* NJU Biochemistry Summary + FSRS Flashcard Button */}
          <div className="qh-card p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                    {activeModeMeta.name} · {activeModeMeta.englishName}
                  </span>
                  <span className="text-xs text-[var(--qh-ink-secondary)]">
                    <MathText text={activeModeMeta.bindingTarget} />
                  </span>
                </div>
                <div className="text-xs font-medium text-[var(--qh-ink)]">
                  <MathText text={`交点与截距漂移规律：${activeModeMeta.lbIntersection}`} />
                </div>
              </div>

              <button
                type="button"
                data-kinetics-save-card="true"
                onClick={handleSaveKineticsCard}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3.5 py-2 text-xs font-semibold transition active:scale-[0.98] ${
                  savedKineticsModes[inhibitionMode]
                    ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    : 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white hover:bg-[var(--qh-accent-hover)]'
                }`}
              >
                {savedKineticsModes[inhibitionMode] ? (
                  <>
                    <CheckCircle size={15} weight="fill" />
                    <span>已存入 FSRS 生物闪卡</span>
                  </>
                ) : (
                  <>
                    <BookmarkSimple size={15} weight="duotone" />
                    <span>一键存入 FSRS 生物闪卡</span>
                  </>
                )}
              </button>
            </div>

            <MathText text={`$$${activeModeMeta.formulaLatex}$$`} />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/65 p-3 space-y-1">
                <div className="text-xs font-semibold text-[var(--qh-ink)]">
                  机理阐释与经典实例
                </div>
                <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  <MathText text={activeModeMeta.equationProse} />
                </p>
                <p className="text-xs leading-relaxed text-[var(--qh-ink)]">
                  <MathText text={`经典代表：${activeModeMeta.classicExamples}`} />
                </p>
              </div>
              <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/45 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                  <Info size={14} weight="duotone" />
                  <span>南大 634/852 生化高频考点</span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  <MathText text={activeModeMeta.njuExamTip} />
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SECTION B: 12-Case Procedural Scientific SVG Assay Troubleshooting   */}
      {/* ==================================================================== */}
      {section === 'assays' && (
        <div className="space-y-4" data-assays-panel="true">
          {/* Category Filter + Score Bar */}
          <div className="qh-card p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  'all',
                  'western_blot',
                  'pcr_gel',
                  'chip_luciferase',
                  'facs',
                ] as const
              ).map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    data-assay-category={cat}
                    onClick={() => {
                      setCategoryFilter(cat);
                      const firstMatch =
                        cat === 'all'
                          ? BIO_ASSAY_CASES[0]
                          : BIO_ASSAY_CASES.find((c) => c.category === cat);
                      if (firstMatch) setActiveCaseId(firstMatch.id);
                    }}
                    className={`rounded-[8px] border px-2.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    {BIO_ASSAY_CATEGORY_LABELS[cat]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                正确 {correctCount} / {answeredCount || BIO_ASSAY_CASES.length}
              </span>
              {answeredCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedAnswers({})}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                >
                  <ArrowCounterClockwise size={13} weight="bold" />
                  <span>重置判读</span>
                </button>
              )}
            </div>
          </div>

          {/* 2-Column Case Selector + Active Assay Workbench */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[296px_minmax(0,1fr)]">
            {/* Case Navigator */}
            <div className="qh-card p-3 space-y-2 max-h-[680px] overflow-y-auto">
              {filteredCases.map((c) => {
                const active = c.id === activeCase.id;
                const ans = selectedAnswers[c.id];
                const solvedRight = ans !== undefined && ans === c.correctIndex;
                const solvedWrong = ans !== undefined && ans !== c.correctIndex;

                return (
                  <button
                    key={c.id}
                    type="button"
                    data-assay-case={c.id}
                    onClick={() => setActiveCaseId(c.id)}
                    className={`w-full rounded-[10px] border p-2.5 text-left transition ${
                      active
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]/75'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] font-bold text-[var(--qh-accent-ink)]">
                        {c.code} · {c.categoryLabel}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--qh-ink-secondary)]">
                          {c.difficulty}
                        </span>
                        {solvedRight && (
                          <CheckCircle
                            size={14}
                            weight="fill"
                            className="text-[var(--qh-accent)]"
                          />
                        )}
                        {solvedWrong && (
                          <XCircle
                            size={14}
                            weight="fill"
                            className="text-[var(--qh-danger)]"
                          />
                        )}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold leading-snug text-[var(--qh-ink)]">
                      {c.title}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Scientific Figure + 4-Choice Diagnosis Panel */}
            <div className="min-w-0 space-y-4">
              <div className="qh-card p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-bold text-[var(--qh-accent-ink)]">
                        {activeCase.code}
                      </span>
                      <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                        {activeCase.categoryLabel}
                      </span>
                      <span className="rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-warn)]">
                        {activeCase.difficulty}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[var(--qh-ink)]">
                      {activeCase.title}
                    </h3>
                    <p className="text-xs text-[var(--qh-ink-secondary)]">
                      <MathText text={activeCase.subtitle} />
                    </p>
                  </div>
                </div>

                {/* Procedural Vector Scientific SVG */}
                <BioAssayFigureSvg assayCase={activeCase} />
              </div>

              {/* 4-Choice Diagnosis Quiz */}
              <div className="qh-card p-4 space-y-3.5">
                <div className="flex items-start gap-2">
                  <ChartBar
                    size={17}
                    weight="duotone"
                    className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
                  />
                  <div className="text-sm font-medium leading-relaxed text-[var(--qh-ink)]">
                    <MathText text={activeCase.question} />
                  </div>
                </div>

                <div className="space-y-2">
                  {activeCase.options.map((opt, idx) => {
                    const letter = ['A', 'B', 'C', 'D'][idx];
                    const picked = currentAnswer === idx;
                    const rightOpt = idx === activeCase.correctIndex;

                    let cardCls =
                      'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent)]';
                    if (isAnswered) {
                      if (rightOpt) {
                        cardCls =
                          'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]/80 text-[var(--qh-ink)]';
                      } else if (picked && !rightOpt) {
                        cardCls =
                          'border-[var(--qh-danger)] bg-[var(--qh-danger-bg)]/80 text-[var(--qh-ink)]';
                      } else {
                        cardCls =
                          'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/50 text-[var(--qh-ink-muted)]';
                      }
                    }

                    return (
                      <button
                        key={letter}
                        type="button"
                        data-assay-option={idx}
                        disabled={isAnswered}
                        onClick={() =>
                          setSelectedAnswers((prev) => ({
                            ...prev,
                            [activeCase.id]: idx,
                          }))
                        }
                        className={`flex w-full items-start gap-2.5 rounded-[10px] border p-3 text-left text-xs leading-relaxed transition ${cardCls}`}
                      >
                        <span
                          className={`font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            isAnswered && rightOpt
                              ? 'bg-[var(--qh-accent)] text-white'
                              : isAnswered && picked && !rightOpt
                                ? 'bg-[var(--qh-danger)] text-white'
                                : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="min-w-0 flex-1">
                          <MathText text={opt} />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Immediate Grading & NJU Lab Troubleshooting Explanation */}
                {isAnswered && (
                  <div
                    data-assay-explanation={activeCase.id}
                    className={`rounded-[12px] border p-4 space-y-3 ${
                      isCorrect
                        ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/45'
                        : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        {isCorrect ? (
                          <CheckCircle
                            size={16}
                            weight="fill"
                            className="text-[var(--qh-accent)]"
                          />
                        ) : (
                          <XCircle
                            size={16}
                            weight="fill"
                            className="text-[var(--qh-danger)]"
                          />
                        )}
                        <span
                          className={
                            isCorrect
                              ? 'text-[var(--qh-accent-ink)]'
                              : 'text-[var(--qh-danger)]'
                          }
                        >
                          {isCorrect
                            ? '判读精准'
                            : `判读偏差 · 正确答案选 ${['A', 'B', 'C', 'D'][activeCase.correctIndex]}`}
                        </span>
                        <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] text-[var(--qh-ink)]">
                          <MathText text={activeCase.diagnosisSummary} />
                        </span>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--qh-ink)]">
                      <MathText text={activeCase.explanation} />
                    </p>

                    <div className="space-y-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3">
                      <div className="text-[11px] font-semibold text-[var(--qh-ink)]">
                        南大实验室标准排障三步法
                      </div>
                      <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                        {activeCase.remediationSteps.map((step, sIdx) => (
                          <li key={sIdx}>
                            <MathText text={step} />
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        data-assay-save-card={activeCase.id}
                        onClick={() => handleSaveAssayCard(activeCase)}
                        className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                          savedAssayCards[activeCase.id]
                            ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent)]'
                        }`}
                      >
                        {savedAssayCards[activeCase.id] ? (
                          <>
                            <CheckCircle size={14} weight="fill" />
                            <span>已存入 FSRS 生物闪卡</span>
                          </>
                        ) : (
                          <>
                            <BookmarkSimple size={14} weight="duotone" />
                            <span>将此排障考点存入 FSRS 闪卡</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleNextCase}
                        className="inline-flex items-center gap-1 rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                      >
                        <span>下一组实验图谱</span>
                        <CaretRight size={13} weight="bold" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BioAssayKineticsLab;
