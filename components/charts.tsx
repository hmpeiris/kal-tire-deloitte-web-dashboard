"use client";

import type { ReactNode } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

import { formatDay } from "@/lib/metrics";

export interface Series {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
}

function Card({ title, height, children }: { title: string; height: number; children: ReactNode }) {
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">{children as React.ReactElement}</ResponsiveContainer>
      </div>
    </figure>
  );
}

const round = (value: unknown) => (typeof value === "number" ? Number(value.toFixed(2)) : String(value ?? ""));

/** Horizontal stacked bars, one row per `label`. */
export function StackedBars({ title, data, series }: {
  title: string;
  data: Record<string, string | number>[];
  series: Series[];
}) {
  const labelWidth = Math.min(220, Math.max(80, ...data.map((row) => String(row.label).length * 7)));
  return (
    <Card title={title} height={Math.max(160, data.length * 28 + 70)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} stroke="#eee" />
        <XAxis type="number" allowDecimals={false} />
        <YAxis type="category" dataKey="label" width={labelWidth} tick={{ fontSize: 12 }} interval={0} />
        <Tooltip formatter={round} />
        <Legend itemSorter={null} />
        {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} stackId="stack" fill={s.color} />)}
      </BarChart>
    </Card>
  );
}

export function GroupedBars({ title, data, xKey, series, yLabel }: {
  title: string;
  data: Record<string, string | number>[];
  xKey: string;
  series: Series[];
  yLabel: string;
}) {
  return (
    <Card title={title} height={340}>
      <BarChart data={data} margin={{ left: 8, right: 16 }}>
        <CartesianGrid vertical={false} stroke="#eee" />
        <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
        <YAxis label={{ value: yLabel, angle: -90, position: "insideLeft", style: { textAnchor: "middle" } }} />
        <Tooltip formatter={round} />
        <Legend itemSorter={null} />
        {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} />)}
      </BarChart>
    </Card>
  );
}

/** Lines over sprint days (`date` is YYYY-MM-DD). */
export function DayLines({ title, data, series, yLabel }: {
  title: string;
  data: Record<string, string | number | undefined>[];
  series: Series[];
  yLabel: string;
}) {
  return (
    <Card title={title} height={340}>
      <LineChart data={data} margin={{ left: 8, right: 16 }}>
        <CartesianGrid stroke="#eee" />
        <XAxis dataKey="date" tickFormatter={(day: string) => formatDay(day)} tick={{ fontSize: 12 }} />
        <YAxis label={{ value: yLabel, angle: -90, position: "insideLeft", style: { textAnchor: "middle" } }} />
        <Tooltip labelFormatter={(day) => formatDay(String(day))} formatter={round} />
        <Legend itemSorter={null} />
        {series.map((s) => (
          <Line
            key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2}
            strokeDasharray={s.dashed ? "6 4" : undefined} dot={!s.dashed} connectNulls={false} isAnimationActive={false}
          />
        ))}
      </LineChart>
    </Card>
  );
}

export function DayBars({ title, data, dataKey, label, color }: {
  title: string;
  data: Record<string, string | number>[];
  dataKey: string;
  label: string;
  color: string;
}) {
  return (
    <Card title={title} height={260}>
      <BarChart data={data} margin={{ left: 8, right: 16 }}>
        <CartesianGrid vertical={false} stroke="#eee" />
        <XAxis dataKey="date" tickFormatter={(day: string) => formatDay(day)} tick={{ fontSize: 12 }} />
        <YAxis allowDecimals={false} />
        <Tooltip labelFormatter={(day) => formatDay(String(day))} />
        <Bar dataKey={dataKey} name={label} fill={color} />
      </BarChart>
    </Card>
  );
}
