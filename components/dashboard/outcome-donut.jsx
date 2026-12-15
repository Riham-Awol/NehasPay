"use client";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";

const SEGMENTS = [
  { key: "successful", label: "Verified", color: "#1d4a3a", soft: "#e6f2ec" },
  { key: "failed", label: "Failed", color: "#b9e88a", soft: "#eef9e2" },
  { key: "pending", label: "Pending", color: "#d3d9d2", soft: "#f2f4f1" },
  { key: "duplicates", label: "Duplicate", color: "#9aa79f", soft: "#eef1ee" },
];

/**
 * Share of verification attempts by outcome.
 * @param {{ metrics: { successful: number, failed: number, pending: number, duplicates: number } }} props
 */
export function OutcomeDonut({ metrics }) {
  const rows = SEGMENTS.map((s) => ({ ...s, value: metrics[s.key] ?? 0 }));
  const total = rows.reduce((n, r) => n + r.value, 0);

  return (
    <div>
      <div className="relative mx-auto size-48">
        {total > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={rows.filter((r) => r.value > 0)}
                dataKey="value"
                nameKey="label"
                innerRadius="62%"
                outerRadius="100%"
                paddingAngle={2}
                startAngle={90}
                endAngle={-270}
                stroke="none"
                isAnimationActive={false}
              >
                {rows
                  .filter((r) => r.value > 0)
                  .map((r) => (
                    <Cell key={r.key} fill={r.color} />
                  ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="border-muted size-full rounded-full border-[18px]" />
        )}
        <div className="bg-lime-soft absolute inset-[24%] flex flex-col items-center justify-center rounded-full text-center">
          <span className="text-muted-foreground text-[11px]">Total attempts</span>
          <span className="text-xl font-bold tabular-nums">{total}</span>
        </div>
      </div>
      <ul className="mt-5 space-y-2.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-3 text-sm">
            <span
              className="w-11 shrink-0 rounded-md border py-0.5 text-center text-xs font-semibold"
              style={{ background: r.soft, borderColor: r.color }}
            >
              {total ? Math.round((r.value / total) * 100) : 0}%
            </span>
            <span>{r.label}</span>
            <span className="ml-auto font-semibold tabular-nums">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
