"use client";

import { LineChart as LineChartIcon } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * Verification volume over time.
 * @param {{ data: Array<{ date: string, verified: number, failed: number }> }} props
 * Renders an honest empty state when `data` is empty.
 */
export function VerificationTrendChart({ data = [] }) {
  if (data.length === 0) {
    return (
      <div className="bg-surface flex h-64 flex-col items-center justify-center rounded-lg border border-dashed text-center">
        <LineChartIcon className="text-muted-foreground size-6" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium">No verification activity yet</p>
        <p className="text-muted-foreground mt-1 max-w-xs text-xs">
          Daily verification volume will appear here once you start verifying payments.
        </p>
      </div>
    );
  }

  return (
    <div className="h-64 w-full" role="img" aria-label="Verification volume chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="fillVerified" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            fontSize={12}
            stroke="var(--muted-foreground)"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            fontSize={12}
            stroke="var(--muted-foreground)"
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 8,
              border: "1px solid var(--border)",
              fontSize: 12,
            }}
          />
          <Area
            type="monotone"
            dataKey="verified"
            name="Verified"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="url(#fillVerified)"
          />
          <Area
            type="monotone"
            dataKey="failed"
            name="Failed"
            stroke="var(--chart-2)"
            strokeWidth={2}
            fill="transparent"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
