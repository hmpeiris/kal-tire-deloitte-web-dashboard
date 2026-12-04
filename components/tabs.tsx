"use client";

import { useEffect, useMemo, useState } from "react";

import { DayBars, DayLines, GroupedBars, StackedBars, type Series } from "./charts";
import { DataTable, Metric, MultiSelect, Notice, Progress, Segmented, Select, Spinner, formatNumber, type Column } from "./ui";
import { apiUrl, getJson, useApi } from "@/lib/client";
import {
  active, applyFilters, boardValue, daysBetween, endOfDay, formatDay, kanbanColumns, localDay, peopleSummary,
  snapshotMetrics, splitTags, sprintDays, statusCounts, summary, withIdeal, type BoardGroup, type Filters, type Snapshot,
} from "@/lib/metrics";
import { STATUS_COLORS, STATUS_ORDER, type ItemsResponse, type Iteration, type StateCategories, type WorkItem } from "@/lib/types";

export interface TabContext {
  sprint: Iteration;
  iterations: Iteration[];
  filtered: WorkItem[];
  visible: WorkItem[];
  states: StateCategories;
  scope: Filters;
  projectUrl: string;
  hasFunctionalArea: boolean;
  skipWeekends: boolean;
  refresh: number;
}

const workItemUrl = (ctx: TabContext, id: number) => `${ctx.projectUrl}/_workitems/edit/${id}`;
const uniqueSorted = (values: Iterable<string>) =>
  [...new Set(values)].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
const statusSeries = (data: Record<string, string | number>[]): Series[] =>
  STATUS_ORDER.filter((s) => data.some((row) => s in row)).map((s) => ({ key: s, label: s, color: STATUS_COLORS[s] }));
const formatChanged = (value: string | null) =>
  value ? new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

function linkColumn(ctx: TabContext): Column<WorkItem> {
  return {
    key: "link", label: "Open", value: (r) => r.id,
    render: (r) => <a href={workItemUrl(ctx, r.id)} target="_blank" rel="noreferrer noopener">↗</a>,
  };
}

const col = (key: keyof WorkItem, label: string, numeric = false): Column<WorkItem> => ({
  key, label, numeric, value: (r) => r[key] as string | number | boolean | null,
});

function Empty() {
  return <Notice>No work items match the current sprint and filters.</Notice>;
}

/* ---------- Overview ---------- */

export function OverviewTab({ ctx }: { ctx: TabContext }) {
  const stats = summary(ctx.filtered);
  const { sprint } = ctx;
  const today = localDay();
  const blocked = ctx.visible.filter((item) => item.status === "Blocked");
  const total = sprint.start && sprint.finish ? Math.max(daysBetween(sprint.start, sprint.finish) + 1, 1) : 0;
  const elapsed = sprint.start ? Math.min(Math.max(daysBetween(sprint.start, today) + 1, 0), total) : 0;
  const byType = statusCounts(ctx.filtered, (i) => i.type);
  const byPerson = statusCounts(ctx.filtered, (i) => i.assignedTo);
  const byArea = statusCounts(ctx.filtered, (i) => i.functionalArea);
  return (
    <>
      <div className="metrics">
        <Metric label="Work items" value={stats.items} />
        <Metric label="To do" value={stats.todo} />
        <Metric label="In progress" value={stats.inProgress} />
        <Metric label="Blocked" value={stats.blocked} />
        <Metric label="Done" value={stats.done} note={stats.items ? `${Math.round((stats.done / stats.items) * 100)}%` : undefined} />
        <Metric label="Points done" value={`${formatNumber(stats.pointsDone)} / ${formatNumber(stats.points)}`} />
        <Metric label="Remaining hours" value={formatNumber(stats.remainingWork)} note={`${formatNumber(stats.completedWork)} h completed`} />
      </div>
      {total > 0 && <Progress value={elapsed / total} text={`Sprint time elapsed: day ${elapsed} of ${total}`} />}
      {total > 0 && stats.items > 0 && (
        <Progress value={stats.done / stats.items} text={`Work items done: ${stats.done} of ${stats.items}`} />
      )}
      {blocked.length > 0 && (
        <>
          <Notice kind="warning">🚫 {blocked.length} blocked work item(s)</Notice>
          <DataTable
            rows={blocked} rowKey={(r) => r.id}
            columns={[linkColumn(ctx), col("id", "ID", true), col("type", "Type"), col("title", "Title"), col("state", "State"),
              col("assignedTo", "Assigned to"), col("tags", "Tags"),
              { key: "changed", label: "Changed", value: (r) => r.changed, render: (r) => formatChanged(r.changed) }]}
          />
        </>
      )}
      {ctx.visible.length === 0 ? <Empty /> : (
        <>
          <div className="grid-2">
            <StackedBars title="Status by work item type" data={byType} series={statusSeries(byType)} />
            <StackedBars title="Status by person" data={byPerson} series={statusSeries(byPerson)} />
          </div>
          {ctx.hasFunctionalArea && (
            <StackedBars title="Status by functional area" data={byArea} series={statusSeries(byArea)} />
          )}
        </>
      )}
    </>
  );
}

/* ---------- People ---------- */

export function PeopleTab({ ctx }: { ctx: TabContext }) {
  const team = useMemo(() => peopleSummary(ctx.filtered), [ctx.filtered]);
  const [person, setPerson] = useState("");
  if (ctx.visible.length === 0) return <Empty />;
  const selected = team.some((t) => t.person === person) ? person : team[0]?.person ?? "";
  const num = (key: keyof (typeof team)[number], label: string): Column<(typeof team)[number]> => ({
    key, label, numeric: true, value: (r) => r[key] as number,
  });
  return (
    <>
      <DataTable
        rows={team} rowKey={(r) => r.person}
        columns={[
          { key: "person", label: "Person", value: (r) => r.person },
          num("items", "Items"), num("toDo", "To do"), num("inProgress", "In progress"), num("blocked", "Blocked"),
          num("done", "Done"), num("points", "Points"), num("pointsDone", "Points done"),
          num("remainingHours", "Remaining h"), num("completedHours", "Completed h"),
          {
            key: "percentDone", label: "% done", value: (r) => r.percentDone,
            render: (r) => <div className="cell-progress"><div style={{ width: `${r.percentDone}%` }} /><span>{r.percentDone}%</span></div>,
          },
        ]}
      />
      <StackedBars
        title="Hours per person"
        data={[...team].sort((a, b) => b.remainingHours + b.completedHours - a.remainingHours - a.completedHours)
          .map((t) => ({ label: t.person, completedHours: t.completedHours, remainingHours: t.remainingHours }))}
        series={[
          { key: "completedHours", label: "Completed hours", color: "#2E9E5B" },
          { key: "remainingHours", label: "Remaining hours", color: "#FF6900" },
        ]}
      />
      <div className="row">
        <Select label="Show work items for" value={selected} options={team.map((t) => ({ value: t.person, label: t.person }))} onChange={setPerson} />
      </div>
      <DataTable
        rows={ctx.visible.filter((i) => i.assignedTo === selected)} rowKey={(r) => r.id}
        columns={[linkColumn(ctx), col("id", "ID", true), col("type", "Type"), col("title", "Title"), col("state", "State"),
          col("points", "Points", true), col("remainingWork", "Remaining h", true), col("completedWork", "Completed h", true),
          col("parent", "Parent", true)]}
      />
    </>
  );
}

/* ---------- Burndown & burnup ---------- */

const BURNDOWN_MEASURES = {
  "Remaining work (hours)": "remainingWork",
  "Remaining story points / effort": "remainingPoints",
  "Open work items": "openItems",
} as const;
type BurndownMeasure = keyof typeof BURNDOWN_MEASURES;
const BURNUP_UNITS = ["Story points / effort", "Work items"] as const;

export function ChartsTab({ ctx }: { ctx: TabContext }) {
  const { sprint } = ctx;
  const today = localDay();
  const days = useMemo(
    () => (sprint.start && sprint.finish ? sprintDays(sprint.start, sprint.finish, ctx.skipWeekends) : []),
    [sprint.start, sprint.finish, ctx.skipWeekends],
  );
  const historyDays = useMemo(() => days.filter((day) => day <= today), [days, today]);
  // Round "now" to 5 minutes so today's snapshot is shared and cached briefly.
  const now = new Date();
  now.setSeconds(0, 0);
  now.setMinutes(now.getMinutes() - (now.getMinutes() % 5));
  const nowKey = now.getTime();

  const [snapshots, setSnapshots] = useState<{ key: string; byDay: Map<string, WorkItem[]>; error?: string }>();
  const requestKey = JSON.stringify([sprint.path, historyDays, nowKey]);
  useEffect(() => {
    if (!historyDays.length) return;
    let cancelled = false;
    const byDay = new Map<string, WorkItem[]>();
    const queue = [...historyDays];
    const worker = async () => {
      for (let day = queue.shift(); day && !cancelled; day = queue.shift()) {
        const asOf = endOfDay(day, new Date(nowKey)).toISOString();
        const result = await getJson<ItemsResponse>(apiUrl("/api/items", { path: sprint.path, asOf }));
        byDay.set(day, result.items);
        if (!cancelled) setSnapshots({ key: requestKey, byDay: new Map(byDay) });
      }
    };
    Promise.all([worker(), worker(), worker(), worker()]).catch(
      (error: Error) => !cancelled && setSnapshots({ key: requestKey, byDay, error: error.message }),
    );
    return () => { cancelled = true; };
  }, [requestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const [measure, setMeasure] = useState<BurndownMeasure>("Remaining work (hours)");
  const [unit, setUnit] = useState<(typeof BURNUP_UNITS)[number]>("Story points / effort");

  const current = snapshots?.key === requestKey ? snapshots : undefined;
  const loaded = current?.byDay.size ?? 0;
  const history: Snapshot[] = useMemo(
    () => (current && loaded === historyDays.length
      ? historyDays.map((day) => snapshotMetrics(day, applyFilters(current.byDay.get(day)!, ctx.scope)))
      : []),
    [current, loaded, historyDays, ctx.scope],
  );

  if (!sprint.start || !sprint.finish) {
    return <Notice>Burndown and burnup need sprint start and finish dates. Set them on the iteration in ADO.</Notice>;
  }
  if (sprint.start > today) return <Notice>This sprint has not started yet.</Notice>;
  if (current?.error) return <Notice kind="error">{current.error}</Notice>;
  if (!history.length) {
    return (
      <>
        <Spinner text={`Loading daily snapshots from ADO… ${loaded} of ${historyDays.length}`} />
        <Progress value={loaded / Math.max(historyDays.length, 1)} text="" />
      </>
    );
  }
  const key = BURNDOWN_MEASURES[measure];
  const points = unit === "Story points / effort";
  const byDay = new Map(history.map((row) => [row.date, row]));
  return (
    <>
      <Segmented label="Burndown measure" value={measure} options={Object.keys(BURNDOWN_MEASURES) as BurndownMeasure[]} onChange={setMeasure} />
      <DayLines
        title={`Burndown – ${measure}`} yLabel={measure} data={withIdeal(history, days, key)}
        series={[{ key: "actual", label: "Actual", color: "#FF6900" }, { key: "ideal", label: "Ideal", color: "#9AA0A6", dashed: true }]}
      />
      <Segmented label="Burnup measure" value={unit} options={BURNUP_UNITS} onChange={setUnit} />
      <DayLines
        title={`Burnup – ${unit}`} yLabel={unit}
        data={days.map((date) => {
          const row = byDay.get(date);
          return { date, scope: row && (points ? row.totalPoints : row.totalItems), completed: row && (points ? row.donePoints : row.doneItems) };
        })}
        series={[{ key: "scope", label: "Scope", color: "#4A6FA5" }, { key: "completed", label: "Completed", color: "#2E9E5B" }]}
      />
      <DayBars
        title="Blocked work items per day" data={history as unknown as Record<string, string | number>[]}
        dataKey="blockedItems" label="Blocked items" color="#D93025"
      />
      <details className="expander">
        <summary>Daily snapshot data</summary>
        <DataTable
          rows={history} rowKey={(r) => r.date}
          columns={(Object.keys(history[0]) as (keyof Snapshot)[]).map((k) => ({
            key: k, label: k, numeric: k !== "date", value: (r: Snapshot) => (k === "date" ? formatDay(r.date, true) : r[k]),
          }))}
        />
      </details>
    </>
  );
}

/* ---------- Kanban board ---------- */

const BOARD_GROUPS: { value: BoardGroup; label: string }[] = [
  { value: "status", label: "Status (To Do / In Progress / Blocked / Done)" },
  { value: "state", label: "State" },
  { value: "boardColumn", label: "Board column" },
];
const SWIMLANES = {
  None: null,
  Person: (i: WorkItem) => i.assignedTo,
  "Functional area": (i: WorkItem) => i.functionalArea,
  "Work item type": (i: WorkItem) => i.type,
  Parent: (i: WorkItem) => (i.parent === null ? "(none)" : String(i.parent)),
} as const;
type Swimlane = keyof typeof SWIMLANES;

export function BoardTab({ ctx }: { ctx: TabContext }) {
  const [groupBy, setGroupBy] = useState<BoardGroup>("status");
  const [swimlane, setSwimlane] = useState<Swimlane>("None");
  const columns = useMemo(() => kanbanColumns(ctx.visible, groupBy, ctx.states), [ctx.visible, groupBy, ctx.states]);
  const laneOf = SWIMLANES[swimlane];
  const lanes = laneOf ? [...new Set(ctx.visible.map(laneOf))].sort() : [null];
  return (
    <>
      <div className="row">
        <Select label="Columns" value={groupBy} options={BOARD_GROUPS} onChange={setGroupBy} />
        <Select label="Swimlanes" value={swimlane} options={Object.keys(SWIMLANES).map((v) => ({ value: v as Swimlane, label: v }))} onChange={setSwimlane} />
      </div>
      {ctx.visible.length === 0 ? <Empty /> : lanes.map((lane) => {
        const laneItems = laneOf ? ctx.visible.filter((i) => laneOf(i) === lane) : ctx.visible;
        return (
          <section key={lane ?? "all"} className="lane">
            {lane !== null && <h3>{swimlane}: {lane} · {laneItems.length}</h3>}
            <div className="board" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(220px, 1fr))` }}>
              {columns.map((column) => {
                const cards = laneItems.filter((i) => boardValue(i, groupBy) === column)
                  .sort((a, b) => (a.priority ?? Infinity) - (b.priority ?? Infinity) || a.id - b.id);
                return (
                  <div key={column} className="board-column">
                    <div className="board-heading"><strong>{column}</strong> · {cards.length}</div>
                    {cards.map((card) => <KanbanCard key={card.id} ctx={ctx} card={card} groupBy={groupBy} />)}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}

function KanbanCard({ ctx, card, groupBy }: { ctx: TabContext; card: WorkItem; groupBy: BoardGroup }) {
  const blocked = card.blocked && card.category !== "Completed" && card.category !== "Removed";
  const details = [card.type, card.assignedTo];
  if (groupBy !== "state") details.push(card.state);
  if (card.points !== null) details.push(`${formatNumber(card.points)} pts`);
  if (card.remainingWork !== null) details.push(`${formatNumber(card.remainingWork)} h left`);
  return (
    <div className={`card${blocked ? " card-blocked" : ""}`} style={{ borderLeftColor: STATUS_COLORS[card.status] }}>
      <div>
        {blocked && <strong className="blocked">🚫 Blocked · </strong>}
        <a href={workItemUrl(ctx, card.id)} target="_blank" rel="noreferrer noopener">#{card.id}</a> {card.title}
      </div>
      <div className="muted small">{details.join(" · ")}</div>
    </div>
  );
}

/* ---------- Velocity ---------- */

const VELOCITY_UNITS = ["Story points / effort", "Work items"] as const;

export function VelocityTab({ ctx }: { ctx: TabContext }) {
  const dated = ctx.iterations.filter((it) => it.start && it.finish && ctx.sprint.finish && it.finish <= ctx.sprint.finish);
  const max = Math.min(dated.length, 12);
  const [count, setCount] = useState(Math.min(dated.length, 6));
  const [unit, setUnit] = useState<(typeof VELOCITY_UNITS)[number]>("Story points / effort");
  const recent = dated.slice(-Math.min(Math.max(count, 1), max));
  const { data, error, loading } = useApi<ItemsResponse>(
    recent.length ? apiUrl("/api/items", { path: recent.map((it) => it.path), refresh: ctx.refresh }) : null,
  );
  if (!dated.length) return <Notice>Velocity needs sprints with start and finish dates.</Notice>;
  const history = data ? active(applyFilters(data.items, ctx.scope)) : [];
  const points = unit === "Story points / effort";
  const rows = recent.map((it) => {
    const inSprint = history.filter((i) => i.iteration === it.path);
    const done = inSprint.filter((i) => i.category === "Completed");
    return {
      sprint: it.name,
      Planned: points ? inSprint.reduce((s, i) => s + (i.points ?? 0), 0) : inSprint.length,
      Completed: points ? done.reduce((s, i) => s + (i.points ?? 0), 0) : done.length,
    };
  });
  return (
    <>
      <div className="row">
        <label className="field">
          <span className="field-label">Sprints to include: {recent.length}</span>
          <input type="range" min={1} max={max} value={recent.length} onChange={(e) => setCount(Number(e.target.value))} />
        </label>
        <Segmented label="Velocity measure" value={unit} options={VELOCITY_UNITS} onChange={setUnit} />
      </div>
      {error ? <Notice kind="error">{error}</Notice> : loading || !data ? <Spinner text="Loading sprint history…" /> : (
        <>
          <GroupedBars
            title={`Velocity – ${unit}`} yLabel={unit} xKey="sprint" data={rows}
            series={[{ key: "Planned", label: "Planned", color: "#B0B7C3" }, { key: "Completed", label: "Completed", color: "#FF6900" }]}
          />
          <div className="metrics">
            <Metric label="Average completed per sprint" value={(rows.reduce((s, r) => s + r.Completed, 0) / rows.length).toFixed(1)} />
          </div>
          <p className="muted small">Uses each work item&apos;s current iteration; items moved to a later sprint count there.</p>
        </>
      )}
    </>
  );
}

/* ---------- Work items ---------- */

const CSV_FIELDS: (keyof WorkItem)[] = [
  "id", "type", "title", "state", "status", "blocked", "assignedTo", "points", "originalEstimate", "remainingWork",
  "completedWork", "priority", "parent", "functionalArea", "area", "tags", "changed",
];

function toCsv(ctx: TabContext, rows: WorkItem[]): string {
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [["link", ...CSV_FIELDS], ...rows.map((r) => [workItemUrl(ctx, r.id), ...CSV_FIELDS.map((f) => r[f])])]
    .map((line) => line.map(escape).join(","))
    .join("\n");
}

export function ItemsTab({ ctx }: { ctx: TabContext }) {
  const [statuses, setStatuses] = useState<string[]>([]);
  const [owners, setOwners] = useState<string[]>([]);
  const [kinds, setKinds] = useState<string[]>([]);
  const [states, setStates] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  const { visible } = ctx;
  const options = {
    statuses: STATUS_ORDER.filter((s) => visible.some((i) => i.status === s)) as string[],
    owners: uniqueSorted(visible.map((i) => i.assignedTo)),
    kinds: uniqueSorted(visible.map((i) => i.type)),
    states: uniqueSorted(visible.map((i) => i.state).filter(Boolean)),
    tags: uniqueSorted(visible.flatMap((i) => splitTags(i.tags))),
  };
  const keep = (values: string[], allowed: string[]) => values.filter((v) => allowed.includes(v));
  const rows = applyFilters(visible, {
    statuses: keep(statuses, options.statuses), people: keep(owners, options.owners), types: keep(kinds, options.kinds),
    states: keep(states, options.states), tags: keep(tags, options.tags), text,
  });
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(ctx, rows)], { type: "text/csv" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "sprint-work-items.csv" });
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <div className="filters-grid">
        <MultiSelect label="Status" options={options.statuses} value={keep(statuses, options.statuses)} onChange={setStatuses} />
        <MultiSelect label="Person" options={options.owners} value={keep(owners, options.owners)} onChange={setOwners} />
        <MultiSelect label="Type" options={options.kinds} value={keep(kinds, options.kinds)} onChange={setKinds} />
        <MultiSelect label="State" options={options.states} value={keep(states, options.states)} onChange={setStates} />
        <MultiSelect label="Tags" options={options.tags} value={keep(tags, options.tags)} onChange={setTags} />
        <label className="field span-2">
          <span className="field-label">Search title or ID</span>
          <input className="input" placeholder="e.g. checkout or 12345" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </div>
      <p className="muted small">{rows.length} of {visible.length} work items</p>
      <DataTable
        rows={rows} rowKey={(r) => r.id} maxHeight={640}
        columns={[
          linkColumn(ctx), col("id", "ID", true), col("type", "Type"), col("title", "Title"), col("state", "State"),
          {
            key: "status", label: "Status", value: (r) => r.status,
            render: (r) => <span className="pill" style={{ background: STATUS_COLORS[r.status] }}>{r.status}</span>,
          },
          col("blocked", "Blocked"), col("assignedTo", "Assigned to"), col("points", "Points", true),
          col("originalEstimate", "Original est.", true), col("remainingWork", "Remaining h", true),
          col("completedWork", "Completed h", true), col("priority", "Priority", true), col("parent", "Parent", true),
          col("functionalArea", "Functional area"), col("area", "Area path"), col("tags", "Tags"),
          { key: "changed", label: "Changed", value: (r) => r.changed, render: (r) => formatChanged(r.changed) },
        ]}
      />
      <button type="button" className="button" onClick={download}>Download CSV</button>
    </>
  );
}
