'use client';

import { Area, ComposedChart, Line, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ChartPoint } from './index';

// Single-series charts. One hue (the chart green), thin marks, recessive grid, hover tooltip.
// Colors come from CSS variables so light and dark themes each use their own validated step.

const axis = { stroke: 'var(--faint)', fontSize: 11, tickLine: false, axisLine: false } as const;

function TooltipBox({ active, payload, format }: { active?: boolean; payload?: { payload: ChartPoint }[]; format: (v: number) => string }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-card">
      <div className="text-muted">{p.label}</div>
      <div className="num text-sm font-semibold text-ink">{format(p.value)}</div>
      {p.note && <div className="text-muted">{p.note}</div>}
    </div>
  );
}

export function TrendLine({ data, format, height = 200, reference }: { data: ChartPoint[]; format: (v: number) => string; height?: number; reference?: number }) {
  const values = data.flatMap((d) => (d.raw !== undefined ? [d.value, d.raw] : [d.value]));
  const hasRaw = data.some((d) => d.raw !== undefined);
  const lo = Math.min(...values), hi = Math.max(...values);
  const pad = (hi - lo) * 0.15 || Math.max(1, hi * 0.05);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart)" stopOpacity={0.18} />
            <stop offset="100%" stopColor="var(--chart)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
        <XAxis dataKey="short" {...axis} minTickGap={24} />
        <YAxis {...axis} width={44} domain={[Math.max(0, lo - pad), hi + pad]} tickFormatter={(v: number) => format(v)} tickCount={4} />
        {reference !== undefined && <ReferenceLine y={reference} stroke="var(--faint)" strokeDasharray="4 4" />}
        <Tooltip content={<TooltipBox format={format} />} cursor={{ stroke: 'var(--faint)', strokeWidth: 1 }} />
        <Area
          type="monotone" dataKey="value" stroke="var(--chart)" strokeWidth={2} fill="url(#trendFill)" isAnimationActive={false}
          dot={data.length <= 24 ? { r: 3, fill: 'var(--chart)', stroke: 'var(--surface)', strokeWidth: 2 } : false}
          activeDot={{ r: 5, fill: 'var(--chart)', stroke: 'var(--surface)', strokeWidth: 2 }}
        />
        {hasRaw && (
          <Line dataKey="raw" stroke="none" isAnimationActive={false} legendType="none"
            dot={{ r: 3, fill: 'var(--surface)', stroke: 'var(--faint)', strokeWidth: 1.5 }} activeDot={false} />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function TrendBars({ data, format, height = 160, reference }: { data: ChartPoint[]; format: (v: number) => string; height?: number; reference?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="short" {...axis} minTickGap={16} />
        <YAxis {...axis} width={32} allowDecimals={false} tickFormatter={(v: number) => format(v)} tickCount={4} />
        {reference !== undefined && <ReferenceLine y={reference} stroke="var(--faint)" strokeDasharray="4 4" />}
        <Tooltip content={<TooltipBox format={format} />} cursor={{ fill: 'var(--surface-2)' }} />
        <Bar dataKey="value" fill="var(--chart)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
