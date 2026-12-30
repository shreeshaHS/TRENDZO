import { useId, useState } from 'react';
import { formatINR } from '../../lib/formatters';

const DEFAULT_PALETTE = [
  'var(--color-accent)',
  'var(--color-success)',
  'var(--color-info)',
  'var(--color-warning)',
  'var(--color-gold)',
  'var(--color-danger)',
  '#8B5CF6',
];

function formatCompactAxis(value, isCurrency = false) {
  const n = Number(value || 0);
  if (isCurrency) {
    if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
    if (n >= 1000) return `₹${(n / 1000).toFixed(0)}k`;
    return `₹${n.toFixed(0)}`;
  }
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}

/**
 * Interactive SVG dual-series Area/Line chart for daily revenue & order trends.
 */
export function TrendAreaChart({
  data = [],
  primaryKey = 'paidRevenue',
  primaryLabel = 'Paid Revenue',
  secondaryKey = 'grossRevenue',
  secondaryLabel = 'Gross Value',
  isCurrency = true,
  height = 230,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const gradId = useId();

  if (!data || data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-textMuted">
        No trend data available yet.
      </div>
    );
  }

  const width = 640;
  const padL = 52;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(Number(d[primaryKey] || 0), Number(d[secondaryKey] || 0)))
  );

  const xAt = (idx) =>
    data.length <= 1 ? padL + plotW / 2 : padL + (idx / (data.length - 1)) * plotW;
  const yAt = (val) => padT + plotH - (Math.max(0, Number(val || 0)) / maxVal) * plotH;

  const primaryPoints = data.map((d, idx) => `${xAt(idx)},${yAt(d[primaryKey])}`).join(' ');
  const secondaryPoints = secondaryKey
    ? data.map((d, idx) => `${xAt(idx)},${yAt(d[secondaryKey])}`).join(' ')
    : '';
  const areaPoints =
    data.length > 0
      ? `${xAt(0)},${padT + plotH} ${primaryPoints} ${xAt(data.length - 1)},${padT + plotH}`
      : '';

  const labelStep = data.length > 18 ? 4 : data.length > 10 ? 2 : 1;
  const activePoint = hoverIdx != null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-textSecondary">
            <span className="h-2.5 w-2.5 rounded-full bg-accent" />
            {primaryLabel}
          </span>
          {secondaryKey && (
            <span className="inline-flex items-center gap-1.5 text-textSecondary">
              <span className="h-2.5 w-2.5 rounded-full border border-info bg-info/30" />
              {secondaryLabel}
            </span>
          )}
        </div>
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface2 px-2.5 py-1 text-[11px] tabular-nums">
            <span className="font-semibold text-textPrimary">{activePoint.label}</span>
            <span className="text-accent">
              {primaryLabel}:{' '}
              {isCurrency ? formatINR(activePoint[primaryKey]) : activePoint[primaryKey]}
            </span>
            {secondaryKey && (
              <span className="text-info">
                {secondaryLabel}:{' '}
                {isCurrency ? formatINR(activePoint[secondaryKey]) : activePoint[secondaryKey]}
              </span>
            )}
            {activePoint.orderCount != null && (
              <span className="text-textMuted">{activePoint.orderCount} order(s)</span>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-textMuted">Hover points to inspect daily totals</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible select-none"
        role="img"
        aria-label={`${primaryLabel} trend chart`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + (1 - t) * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="var(--color-border)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                fill="var(--color-text-muted)"
                fontSize="10"
              >
                {formatCompactAxis(maxVal * t, isCurrency)}
              </text>
            </g>
          );
        })}

        {secondaryPoints && (
          <polyline
            fill="none"
            stroke="var(--color-info)"
            strokeWidth="2"
            strokeDasharray="5 4"
            points={secondaryPoints}
          />
        )}

        {areaPoints && <polygon fill={`url(#${gradId})`} points={areaPoints} />}

        <polyline
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={primaryPoints}
        />

        {data.map((d, idx) => {
          const cx = xAt(idx);
          const cy = yAt(d[primaryKey]);
          const isHovered = hoverIdx === idx;
          return (
            <g key={d.date || idx}>
              {idx % labelStep === 0 && (
                <text
                  x={cx}
                  y={height - 6}
                  textAnchor="middle"
                  fill="var(--color-text-muted)"
                  fontSize="10"
                >
                  {d.label}
                </text>
              )}
              {isHovered && (
                <line
                  x1={cx}
                  y1={padT}
                  x2={cx}
                  y2={padT + plotH}
                  stroke="var(--color-border-strong)"
                  strokeWidth="1"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 5 : 3}
                fill={isHovered ? 'var(--color-accent)' : 'var(--color-surface-1)'}
                stroke="var(--color-accent)"
                strokeWidth="2"
              />
              <rect
                x={cx - Math.max(10, plotW / data.length / 2)}
                y={padT}
                width={Math.max(20, plotW / data.length)}
                height={plotH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Interactive SVG grouped column bar chart (e.g. Collections vs Refunds).
 */
export function GroupedBarChart({
  data = [],
  primaryKey = 'collected',
  primaryLabel = 'Collected',
  secondaryKey = 'refunded',
  secondaryLabel = 'Refunded',
  isCurrency = true,
  height = 220,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-textMuted">
        No bar chart data available yet.
      </div>
    );
  }

  const width = 640;
  const padL = 52;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(Number(d[primaryKey] || 0), Number(d[secondaryKey] || 0)))
  );

  const slotW = plotW / data.length;
  const barW = Math.max(4, Math.min(18, (slotW - 8) / (secondaryKey ? 2 : 1)));
  const labelStep = data.length > 16 ? 3 : data.length > 10 ? 2 : 1;
  const active = hoverIdx != null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-textSecondary">
            <span className="h-2.5 w-2.5 rounded-sm bg-success" />
            {primaryLabel}
          </span>
          {secondaryKey && (
            <span className="inline-flex items-center gap-1.5 text-textSecondary">
              <span className="h-2.5 w-2.5 rounded-sm bg-danger" />
              {secondaryLabel}
            </span>
          )}
        </div>
        {active ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface2 px-2.5 py-1 text-[11px] tabular-nums">
            <span className="font-semibold text-textPrimary">{active.label}</span>
            <span className="text-success">
              {primaryLabel}: {isCurrency ? formatINR(active[primaryKey]) : active[primaryKey]}
            </span>
            {secondaryKey && (
              <span className="text-danger">
                {secondaryLabel}:{' '}
                {isCurrency ? formatINR(active[secondaryKey]) : active[secondaryKey]}
              </span>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-textMuted">Hover bars to inspect values</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible select-none"
        role="img"
        aria-label={`${primaryLabel} vs ${secondaryLabel} bar chart`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + (1 - t) * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="var(--color-border)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                fill="var(--color-text-muted)"
                fontSize="10"
              >
                {formatCompactAxis(maxVal * t, isCurrency)}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const xCenter = padL + idx * slotW + slotW / 2;
          const v1 = Math.max(0, Number(d[primaryKey] || 0));
          const v2 = secondaryKey ? Math.max(0, Number(d[secondaryKey] || 0)) : 0;
          const h1 = (v1 / maxVal) * plotH;
          const h2 = (v2 / maxVal) * plotH;
          const isHovered = hoverIdx === idx;

          return (
            <g
              key={d.date || d.key || idx}
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(idx)}
            >
              {isHovered && (
                <rect
                  x={padL + idx * slotW + 1}
                  y={padT}
                  width={Math.max(4, slotW - 2)}
                  height={plotH}
                  rx="4"
                  fill="var(--color-surface-2)"
                  opacity="0.7"
                />
              )}
              <rect
                x={secondaryKey ? xCenter - barW - 1 : xCenter - barW / 2}
                y={padT + plotH - Math.max(h1, v1 > 0 ? 2 : 0)}
                width={barW}
                height={Math.max(h1, v1 > 0 ? 2 : 0)}
                rx="3"
                fill="var(--color-success)"
              />
              {secondaryKey && (
                <rect
                  x={xCenter + 1}
                  y={padT + plotH - Math.max(h2, v2 > 0 ? 2 : 0)}
                  width={barW}
                  height={Math.max(h2, v2 > 0 ? 2 : 0)}
                  rx="3"
                  fill="var(--color-danger)"
                />
              )}
              {idx % labelStep === 0 && (
                <text
                  x={xCenter}
                  y={height - 6}
                  textAnchor="middle"
                  fill="var(--color-text-muted)"
                  fontSize="10"
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Interactive SVG Donut / Ring chart with legend and center summary.
 */
export function DonutBreakdownChart({
  slices = [],
  centerLabel = 'Total',
  formatValue = (v) => String(v),
  emptyText = 'No breakdown data yet.',
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const total = (slices || []).reduce((s, x) => s + Number(x.value || 0), 0);

  if (!slices || slices.length === 0 || total === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-textMuted">
        {emptyText}
      </div>
    );
  }

  const size = 160;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  let offsetAccumulator = 0;
  const arcs = slices.map((slice, idx) => {
    const val = Number(slice.value || 0);
    const dash = (val / total) * circumference;
    const offset = -offsetAccumulator;
    offsetAccumulator += dash;
    return {
      ...slice,
      color: slice.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length],
      dash,
      offset,
      percent: ((val / total) * 100).toFixed(1),
    };
  });

  const active = hoverIdx != null ? arcs[hoverIdx] : null;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={centerLabel}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="var(--color-surface-3)"
            strokeWidth="18"
          />
          {arcs.map((arc, idx) => (
            <circle
              key={arc.key || arc.label}
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={hoverIdx === idx ? 22 : 18}
              strokeDasharray={`${arc.dash} ${circumference}`}
              strokeDashoffset={arc.offset}
              transform={`rotate(-90 ${cx} ${cy})`}
              className="cursor-pointer transition-all duration-150"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-textMuted">
            {active ? active.label : centerLabel}
          </span>
          <span className="font-display text-lg font-bold tabular-nums text-textPrimary">
            {active ? `${active.percent}%` : formatValue(total)}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2">
        {arcs.map((arc, idx) => (
          <div
            key={arc.key || arc.label}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${
              hoverIdx === idx
                ? 'border-accent/60 bg-surface2'
                : 'border-border/70 bg-surface2/40'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: arc.color }}
              />
              <span className="truncate font-medium capitalize text-textPrimary">{arc.label}</span>
            </div>
            <span className="shrink-0 tabular-nums text-textSecondary">
              <strong className="text-textPrimary">{formatValue(arc.value)}</strong>{' '}
              <span className="text-[11px] text-textMuted">({arc.percent}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Clean horizontal progress/comparison bars for workload or category splits.
 */
export function HorizontalBarList({
  items = [],
  formatValue = (v) => String(v),
  emptyText = 'No breakdown data yet.',
}) {
  if (!items || items.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center text-xs text-textMuted">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(1, ...items.map((i) => Number(i.value || 0)));

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const val = Number(item.value || 0);
        const pct = Math.max(val > 0 ? 4 : 0, Math.round((val / maxVal) * 100));
        const color = item.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length];
        return (
          <div key={item.key || item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-medium text-textPrimary">{item.label}</span>
              <span className="tabular-nums font-semibold text-textSecondary">
                {formatValue(val)}
                {item.hint ? (
                  <span className="ml-1.5 text-[11px] font-normal text-textMuted">{item.hint}</span>
                ) : null}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface3">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
