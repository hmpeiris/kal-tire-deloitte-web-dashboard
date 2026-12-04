import {
  CATEGORY_ORDER, NOT_SET, STATUS_ORDER,
  type Category, type Iteration, type StateCategories, type Status, type WorkItem,
} from "./types";

const CATEGORY_LABELS: Record<Category, Status> = {
  Proposed: "To Do", InProgress: "In Progress", Resolved: "Resolved", Completed: "Done", Removed: "Removed",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const fold = (value: string) => value.toLocaleLowerCase();

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

export function splitTags(value: string | null | undefined): string[] {
  return String(value ?? "").split(";").map((tag) => tag.trim()).filter(Boolean);
}

export function sum(values: Iterable<number | null | undefined>): number {
  let total = 0;
  for (const value of values) total += value ?? 0;
  return total;
}

/** Convert a raw ADO work item into the dashboard shape, deriving category, blocked and status. */
export function toWorkItem(
  raw: { id: number; fields?: Record<string, unknown> },
  states: StateCategories,
  functionalAreaField: string | null = null,
): WorkItem {
  const fields = raw.fields ?? {};
  const type = toText(fields["System.WorkItemType"]);
  const state = toText(fields["System.State"]);
  const tags = toText(fields["System.Tags"]);
  const assigned = fields["System.AssignedTo"] as { displayName?: string } | string | undefined;
  const assignedTo = (typeof assigned === "object" && assigned ? assigned.displayName : assigned) || "Unassigned";
  const area = functionalAreaField ? fields[functionalAreaField] : undefined;

  const known = states[type]?.find(([name]) => name === state)?.[1];
  const fallback: Category = state === "Done" || state === "Closed" ? "Completed" : "InProgress";
  const category = (CATEGORY_ORDER as readonly string[]).includes(known ?? "") ? (known as Category) : fallback;
  const blocked = fold(toText(fields["Microsoft.VSTS.CMMI.Blocked"])) === "yes"
    || splitTags(tags).some((tag) => fold(tag) === "blocked")
    || fold(state) === "blocked";
  const open = category !== "Completed" && category !== "Removed";

  return {
    id: raw.id,
    title: toText(fields["System.Title"]),
    type,
    state,
    assignedTo,
    iteration: toText(fields["System.IterationPath"]),
    area: toText(fields["System.AreaPath"]),
    tags,
    parent: toNumber(fields["System.Parent"]),
    boardColumn: toText(fields["System.BoardColumn"]) || null,
    changed: toText(fields["System.ChangedDate"]) || null,
    priority: toNumber(fields["Microsoft.VSTS.Common.Priority"]),
    originalEstimate: toNumber(fields["Microsoft.VSTS.Scheduling.OriginalEstimate"]),
    remainingWork: toNumber(fields["Microsoft.VSTS.Scheduling.RemainingWork"]),
    completedWork: toNumber(fields["Microsoft.VSTS.Scheduling.CompletedWork"]),
    // Agile, Scrum and CMMI each name the size estimate differently.
    points: toNumber(fields["Microsoft.VSTS.Scheduling.StoryPoints"])
      ?? toNumber(fields["Microsoft.VSTS.Scheduling.Effort"])
      ?? toNumber(fields["Microsoft.VSTS.Scheduling.Size"]),
    functionalArea: area === null || area === undefined || String(area).trim() === "" ? NOT_SET : String(area).trim(),
    category,
    blocked,
    status: blocked && open ? "Blocked" : CATEGORY_LABELS[category],
  };
}

/* ---------- iterations ---------- */

/** Iterations strictly below `root` (all iterations when blank). */
export function iterationsUnder(iterations: Iteration[], root: string): Iteration[] {
  const trimmed = root.trim().replace(/^\\+|\\+$/g, "");
  if (!trimmed) return iterations;
  const prefix = fold(trimmed) + "\\";
  return iterations.filter((it) => fold(it.path).startsWith(prefix));
}

/** Every path that contains at least one iteration, for choosing the sprint root. */
export function iterationFolders(iterations: Iteration[]): string[] {
  const folders = new Set<string>();
  for (const it of iterations) {
    const parts = it.path.split("\\");
    for (let end = 1; end < parts.length; end++) folders.add(parts.slice(0, end).join("\\"));
  }
  return [...folders].sort((a, b) => fold(a).localeCompare(fold(b)));
}

export function formatDay(day: string, withYear = false): string {
  const [year, month, date] = day.split("-").map(Number);
  return `${MONTHS[month - 1]} ${String(date).padStart(2, "0")}${withYear ? `, ${year}` : ""}`;
}

/** Path relative to `root` plus dates, e.g. 'Sprint 1 (Nov 11 - Dec 09)'. */
export function iterationLabel(it: Iteration, root = ""): string {
  const prefix = root.trim().replace(/^\\+|\\+$/g, "") + "\\";
  const name = root.trim() && fold(it.path).startsWith(fold(prefix)) ? it.path.slice(prefix.length) : it.path;
  return it.start && it.finish ? `${name} (${formatDay(it.start)} - ${formatDay(it.finish)})` : name;
}

export function defaultSprint(iterations: Iteration[], today: string): number {
  const dated = iterations.flatMap((it, i) => (it.start && it.finish ? [i] : []));
  const current = dated.filter((i) => iterations[i].start! <= today && today <= iterations[i].finish!);
  const past = dated.filter((i) => iterations[i].finish! < today);
  const pick = [current, past, dated, [0]].find((list) => list.length > 0)!;
  return pick[pick.length - 1];
}

/* ---------- filters and summaries ---------- */

export function active(items: WorkItem[]): WorkItem[] {
  return items.filter((item) => item.category !== "Removed");
}

export interface Filters {
  people?: string[];
  types?: string[];
  areas?: string[];
  functionalAreas?: string[];
  statuses?: string[];
  states?: string[];
  tags?: string[];
  text?: string;
}

export function applyFilters(items: WorkItem[], filters: Filters): WorkItem[] {
  const { people = [], types = [], areas = [], functionalAreas = [], statuses = [], states = [], tags = [] } = filters;
  const wantedTags = new Set(tags.map(fold));
  const needle = fold((filters.text ?? "").trim());
  return items.filter((item) =>
    (!functionalAreas.length || functionalAreas.includes(item.functionalArea))
    && (!statuses.length || statuses.includes(item.status))
    && (!states.length || states.includes(item.state))
    && (!wantedTags.size || splitTags(item.tags).some((tag) => wantedTags.has(fold(tag))))
    && (!needle || fold(item.title).includes(needle) || String(item.id) === needle.replace(/^#+/, ""))
    && (!people.length || people.includes(item.assignedTo))
    && (!types.length || types.includes(item.type))
    && (!areas.length || areas.some((a) => item.area === a || item.area.startsWith(a + "\\"))),
  );
}

export function summary(items: WorkItem[]) {
  const live = active(items);
  const done = live.filter((item) => item.category === "Completed");
  const open = live.filter((item) => item.category !== "Completed");
  return {
    items: live.length,
    done: done.length,
    inProgress: live.filter((item) => item.status === "In Progress" || item.status === "Resolved").length,
    blocked: live.filter((item) => item.status === "Blocked").length,
    todo: live.filter((item) => item.status === "To Do").length,
    points: sum(live.map((item) => item.points)),
    pointsDone: sum(done.map((item) => item.points)),
    remainingWork: sum(open.map((item) => item.remainingWork)),
    completedWork: sum(live.map((item) => item.completedWork)),
  };
}

export interface PersonSummary {
  person: string;
  items: number;
  toDo: number;
  inProgress: number;
  blocked: number;
  done: number;
  points: number;
  pointsDone: number;
  remainingHours: number;
  completedHours: number;
  percentDone: number;
}

export function peopleSummary(items: WorkItem[]): PersonSummary[] {
  const groups = new Map<string, WorkItem[]>();
  for (const item of active(items)) groups.set(item.assignedTo, [...(groups.get(item.assignedTo) ?? []), item]);
  return [...groups].map(([person, group]) => {
    const s = summary(group);
    return {
      person, items: s.items, toDo: s.todo, inProgress: s.inProgress, blocked: s.blocked, done: s.done,
      points: s.points, pointsDone: s.pointsDone, remainingHours: s.remainingWork, completedHours: s.completedWork,
      percentDone: Math.round((s.done / s.items) * 100),
    };
  }).sort((a, b) => b.items - a.items);
}

/** Count active items per (`key`, status), for stacked status bars. */
export function statusCounts(items: WorkItem[], key: (item: WorkItem) => string) {
  const rows = new Map<string, Record<string, number | string>>();
  for (const item of active(items)) {
    const label = key(item);
    const row = rows.get(label) ?? { label, total: 0 };
    row[item.status] = ((row[item.status] as number) ?? 0) + 1;
    row.total = (row.total as number) + 1;
    rows.set(label, row);
  }
  return [...rows.values()].sort((a, b) => (b.total as number) - (a.total as number));
}

/* ---------- burndown / burnup ---------- */

function parseDay(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date));
}

export function localDay(moment: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

export function daysBetween(start: string, finish: string): number {
  return Math.round((parseDay(finish).getTime() - parseDay(start).getTime()) / 86_400_000);
}

export function sprintDays(start: string, finish: string, skipWeekends = true): string[] {
  const days: string[] = [];
  for (let offset = 0; offset <= daysBetween(start, finish); offset++) {
    days.push(new Date(parseDay(start).getTime() + offset * 86_400_000).toISOString().slice(0, 10));
  }
  const weekdays = days.filter((day) => ![0, 6].includes(parseDay(day).getUTCDay()));
  return skipWeekends && weekdays.length ? weekdays : days;
}

/** 23:59:59 local time on `day`, capped at `now`. */
export function endOfDay(day: string, now: Date = new Date()): Date {
  const [year, month, date] = day.split("-").map(Number);
  const moment = new Date(year, month - 1, date, 23, 59, 59);
  return moment < now ? moment : now;
}

export interface Snapshot {
  date: string;
  remainingWork: number;
  openItems: number;
  blockedItems: number;
  totalItems: number;
  doneItems: number;
  totalPoints: number;
  donePoints: number;
  remainingPoints: number;
}

export function snapshotMetrics(day: string, items: WorkItem[]): Snapshot {
  const live = active(items);
  const done = live.filter((item) => item.category === "Completed");
  const open = live.filter((item) => item.category !== "Completed");
  return {
    date: day,
    remainingWork: sum(open.map((item) => item.remainingWork)),
    openItems: open.length,
    blockedItems: live.filter((item) => item.status === "Blocked").length,
    totalItems: live.length,
    doneItems: done.length,
    totalPoints: sum(live.map((item) => item.points)),
    donePoints: sum(done.map((item) => item.points)),
    remainingPoints: sum(open.map((item) => item.points)),
  };
}

/** One row per sprint day with a linear ideal trend from the first day's value to zero. */
export function withIdeal(history: Snapshot[], days: string[], key: keyof Omit<Snapshot, "date">) {
  if (!history.length || !days.length) return [];
  const start = history[0][key];
  const steps = Math.max(days.length - 1, 1);
  const byDay = new Map(history.map((row) => [row.date, row[key]]));
  return days.map((date, index) => ({ date, ideal: start - (start * index) / steps, actual: byDay.get(date) }));
}

/* ---------- kanban ---------- */

export type BoardGroup = "status" | "state" | "boardColumn";
export const NO_BOARD_COLUMN = "(no board column)";

export function boardValue(item: WorkItem, groupBy: BoardGroup): string {
  return groupBy === "boardColumn" ? item.boardColumn ?? NO_BOARD_COLUMN : item[groupBy];
}

/** Columns ordered by workflow category, then process state order, then name. */
export function kanbanColumns(items: WorkItem[], groupBy: BoardGroup, states: StateCategories): string[] {
  if (groupBy === "status") {
    const present = new Set(items.map((item) => item.status));
    return STATUS_ORDER.filter((status) => present.has(status));
  }
  const fallback: [number, number] = [1, 99];
  const less = (a: [number, number], b: [number, number]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const rank = new Map<string, [number, number]>();
  for (const typeStates of Object.values(states)) {
    typeStates.forEach(([state, category], position) => {
      const index = (CATEGORY_ORDER as readonly string[]).indexOf(category);
      const value: [number, number] = [index >= 0 ? index : 1, position];
      const current = rank.get(state);
      if (!current || less(value, current)) rank.set(state, value);
    });
  }
  if (groupBy === "boardColumn") {
    const columnStates = new Map<string, string[]>();
    for (const item of items) {
      const column = boardValue(item, groupBy);
      columnStates.set(column, [...(columnStates.get(column) ?? []), item.state]);
    }
    const stateRank = new Map(rank);
    for (const [column, columnItemStates] of columnStates) {
      rank.set(column, columnItemStates.map((s) => stateRank.get(s) ?? fallback)
        .reduce((best, value) => (less(value, best) ? value : best)));
    }
  }
  const values = [...new Set(items.map((item) => boardValue(item, groupBy)))];
  return values.sort((a, b) => {
    const [ra, rb] = [rank.get(a) ?? fallback, rank.get(b) ?? fallback];
    return ra[0] - rb[0] || ra[1] - rb[1] || (a < b ? -1 : a > b ? 1 : 0);
  });
}
