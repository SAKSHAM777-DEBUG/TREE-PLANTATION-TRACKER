import { Ruler, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { GrowthLog } from '../types/tracker';
import { formatShortDate } from '../utils/dateUtils';

interface GrowthChartProps {
  logs: GrowthLog[];
  species: string;
}

export function GrowthChart({ logs, species }: GrowthChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-6 text-center">
        <Ruler className="h-7 w-7 text-[var(--text-muted)] mx-auto mb-2" aria-hidden="true" />
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          No growth measurements logged yet
        </p>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Record the first height and trunk diameter reading below to start tracking growth over time.
        </p>
      </div>
    );
  }

  const width = 640;
  const height = 220;
  const padL = 48;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const heights = sorted.map((l) => l.height_cm);
  const minH = Math.max(0, Math.floor((Math.min(...heights) * 0.85) / 10) * 10);
  const maxH = Math.ceil((Math.max(...heights) * 1.1) / 10) * 10 || 100;
  const rangeH = Math.max(20, maxH - minH);

  const getX = (idx: number) => {
    if (sorted.length === 1) return padL + plotW / 2;
    return padL + (idx / (sorted.length - 1)) * plotW;
  };

  const getY = (val: number) => {
    return padT + plotH - ((val - minH) / rangeH) * plotH;
  };

  const linePath = sorted
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.height_cm).toFixed(1)}`)
    .join(' ');

  const areaPath =
    sorted.length > 1
      ? `${linePath} L ${getX(sorted.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const firstReading = sorted[0];
  const latestReading = sorted[sorted.length - 1];
  const netGain = latestReading.height_cm - firstReading.height_cm;

  const yTicks = [minH, Math.round(minH + rangeH / 2), maxH];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span className="text-xs sm:text-sm font-medium text-[var(--text-secondary)]">
            {species} Height Trajectory ({sorted.length}{' '}
            {sorted.length === 1 ? 'reading' : 'readings'})
          </span>
        </div>
        {sorted.length >= 2 && (
          <span className="text-xs font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 rounded-lg px-2.5 py-0.5">
            {netGain >= 0 ? `+${netGain}` : netGain} cm total gain
          </span>
        )}
      </div>

      <div className="relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[420px] h-auto block"
          role="img"
          aria-label="Tree height growth trajectory chart"
        >
          <defs>
            <linearGradient id="growthAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16A34A" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#16A34A" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y Labels */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray="4 4"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11.5"
                  fill="var(--text-muted)"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          <text
            x={14}
            y={padT + 8}
            fontSize="11"
            fill="var(--text-muted)"
            fontFamily="Manrope, sans-serif"
          >
            cm
          </text>

          {/* Area & Line */}
          {areaPath && <path d={areaPath} fill="url(#growthAreaGrad)" />}
          {sorted.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--accent-text)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data Points & X Axis Dates */}
          {sorted.map((pt, idx) => {
            const cx = getX(idx);
            const cy = getY(pt.height_cm);
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={pt.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 8 : 5.5}
                  fill="#16A34A"
                  stroke="var(--bg-surface)"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={cy - 11}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--text-primary)"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pt.height_cm} cm
                </text>
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="var(--text-muted)"
                  fontFamily="Manrope, sans-serif"
                >
                  {formatShortDate(pt.date)}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && sorted[hoveredIdx] && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              {formatShortDate(sorted[hoveredIdx].date)} ·{' '}
              <span className="font-mono tabular-nums">
                {sorted[hoveredIdx].height_cm} cm height
              </span>
            </span>
            <span className="text-[var(--text-muted)] font-mono tabular-nums">
              {sorted[hoveredIdx].trunk_diameter_cm
                ? `Trunk: ${sorted[hoveredIdx].trunk_diameter_cm} cm`
                : 'Trunk: —'}{' '}
              ·{' '}
              {sorted[hoveredIdx].canopy_spread_cm
                ? `Canopy: ${sorted[hoveredIdx].canopy_spread_cm} cm`
                : 'Canopy: —'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
