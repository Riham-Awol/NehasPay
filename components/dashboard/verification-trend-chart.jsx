"use client";

import { BarChart3 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// SVG presentation attributes don't resolve CSS variables, so the chart uses
// concrete colours matching the --chart-1 / --chart-2 / --border tokens.
const COLORS = { verified: "#1d4a3a", failed: "#b9e88a", grid: "#e6eae4", axis: "#6c7a73" };

function TrendTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-card rounded-lg border px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold">{label}</p>
      <p className="flex justify-between gap-4">
        <span className="text-muted-foreground">Verified</span>
        <span className="font-medium tabular-nums">{row.verified}</span>
      </p>
      <p className="flex justify-between gap-4">
        <span className="text-muted-foreground">Failed</span>
        <span className="font-medium tabular-nums">{row.failed}</span>
      </p>
    </div>
  );
}

/**
 * Verification volume over time: verified attempts above the axis, failed
 * (mismatch, not found, reversed) below it.
 * @param {{ data: Array<{ date: string, verified: number, failed: number }> }} props
 * Renders an honest empty state when `data` is empty.
 */
export function VerificationTrendChart({ data = [] }) {
  if (data.length === 0) {
    return (
      <div className="bg-surface flex h-64 flex-col items-center justify-center rounded-xl border border-dashed text-center">
        <BarChart3 className="text-muted-foreground size-6" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium">No verification activity yet</p>
        <p className="text-muted-foreground mt-1 max-w-xs text-xs">
          Daily verification volume will appear here once you start verifying payments.
        </p>
      </div>
    );
  }

  // Long periods would make bars hair-thin; show at most the last 31 days.
  const rows = data.slice(-31).map((d) => ({ ...d, failedNeg: -d.failed }));
  const max = Math.max(1, ...rows.map((r) => Math.max(r.verified, r.failed)));

  return (
    <div className="h-64 w-full" role="img" aria-label="Verified and failed attempts per day">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          stackOffset="sign"
          margin={{ top: 8, right: 4, left: -20, bottom: 0 }}
          barCategoryGap="22%"
        >
          <CartesianGrid vertical={false} stroke={COLORS.grid} strokeDasharray="3 3" />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            fontSize={12}
            stroke={COLORS.axis}
            minTickGap={12}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            fontSize={12}
            stroke={COLORS.axis}
            allowDecimals={false}
            domain={[-max, max]}
            tickFormatter={(v) => Math.abs(v)}
          />
          <ReferenceLine y={0} stroke={COLORS.grid} />
          <Tooltip content={<TrendTooltip />} cursor={{ fill: "rgba(29,74,58,0.05)" }} />
          <Bar
            isAnimationActive={false}
            dataKey="verified"
            name="Verified"
            stackId="a"
            fill={COLORS.verified}
            radius={[5, 5, 0, 0]}
          />
          <Bar
            isAnimationActive={false}
            dataKey="failedNeg"
            name="Failed"
            stackId="a"
            fill={COLORS.failed}
            radius={[5, 5, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
