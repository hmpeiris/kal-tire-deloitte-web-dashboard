"use client";

import { useMemo, useState, type ReactNode } from "react";

export function MultiSelect({ label, options, value, onChange, disabled, placeholder = "All", help }: {
  label: string;
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
  help?: string;
}) {
  const [query, setQuery] = useState("");
  const shown = options.filter((option) => option.toLowerCase().includes(query.toLowerCase()));
  const toggle = (option: string) =>
    onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option]);
  return (
    <div className="field" title={help}>
      <span className="field-label">{label}</span>
      <details className={`multiselect${disabled ? " disabled" : ""}`}>
        <summary onClick={(event) => disabled && event.preventDefault()}>
          {value.length ? `${value.length} selected` : <span className="muted">{placeholder}</span>}
        </summary>
        <div className="multiselect-menu">
          {options.length > 8 && (
            <input className="input" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
          )}
          {value.length > 0 && <button type="button" className="link-button" onClick={() => onChange([])}>Clear</button>}
          {shown.map((option) => (
            <label key={option} className="check">
              <input type="checkbox" checked={value.includes(option)} onChange={() => toggle(option)} />
              <span>{option}</span>
            </label>
          ))}
          {!shown.length && <span className="muted">No options</span>}
        </div>
      </details>
      {value.length > 0 && (
        <div className="chips">
          {value.map((v) => (
            <button type="button" key={v} className="chip" onClick={() => toggle(v)} title="Remove">{v} ×</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Select<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select
        className="input"
        value={String(value)}
        onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value)!.value)}
      >
        {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            type="button" key={option} role="radio" aria-checked={option === value}
            className={option === value ? "active" : ""} onClick={() => onChange(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Metric({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="metric">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      {note !== undefined && <div className="metric-note">{note}</div>}
    </div>
  );
}

export function Progress({ value, text }: { value: number; text: string }) {
  return (
    <div className="progress">
      <div className="progress-text">{text}</div>
      <div className="progress-track"><div className="progress-bar" style={{ width: `${Math.min(Math.max(value, 0), 1) * 100}%` }} /></div>
    </div>
  );
}

export function Notice({ kind = "info", children }: { kind?: "info" | "warning" | "error"; children: ReactNode }) {
  return <div className={`notice notice-${kind}`}>{children}</div>;
}

export function Spinner({ text }: { text: string }) {
  return <div className="spinner"><span className="spinner-dot" />{text}</div>;
}

export interface Column<T> {
  key: string;
  label: string;
  value: (row: T) => string | number | boolean | null | undefined;
  render?: (row: T) => ReactNode;
  numeric?: boolean;
}

export function DataTable<T>({ rows, columns, rowKey, maxHeight = 480 }: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  maxHeight?: number;
}) {
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(null);
  const sorted = useMemo(() => {
    const column = columns.find((c) => c.key === sort?.key);
    if (!column) return rows;
    const compare = (a: T, b: T) => {
      const [x, y] = [column.value(a), column.value(b)];
      if (x === y) return 0;
      if (x === null || x === undefined || x === "") return 1;
      if (y === null || y === undefined || y === "") return -1;
      const result = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort!.desc ? -result : result;
    };
    return [...rows].sort(compare);
  }, [rows, columns, sort]);
  return (
    <div className="table-wrap" style={{ maxHeight }}>
      <table className="table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key} className={c.numeric ? "num" : undefined}
                onClick={() => setSort(sort?.key === c.key ? { key: c.key, desc: !sort.desc } : { key: c.key, desc: false })}
              >
                {c.label}{sort?.key === c.key ? (sort.desc ? " ↓" : " ↑") : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? "num" : undefined}>
                  {c.render ? c.render(row) : formatCell(c.value(row))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function formatCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(1);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value;
}

export function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}
