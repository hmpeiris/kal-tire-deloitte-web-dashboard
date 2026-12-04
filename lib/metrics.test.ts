import { describe, expect, it } from "vitest";

import {
  applyFilters, defaultSprint, iterationLabel, kanbanColumns, sprintDays, summary, toWorkItem, withIdeal, type Snapshot,
} from "./metrics";
import type { StateCategories } from "./types";

const states: StateCategories = {
  Task: [["New", "Proposed"], ["Active", "InProgress"], ["Closed", "Completed"], ["Removed", "Removed"]],
  Bug: [["Proposed", "Proposed"], ["Committed", "InProgress"], ["Resolved", "Resolved"], ["Done", "Completed"]],
};

const item = (id: number, fields: Record<string, unknown>) =>
  toWorkItem({ id, fields: { "System.WorkItemType": "Task", "System.State": "Active", ...fields } }, states, "Custom.FA");

describe("toWorkItem", () => {
  it("derives blocked status from field, tag or state, but not for done items", () => {
    expect(item(1, { "Microsoft.VSTS.CMMI.Blocked": "Yes" }).status).toBe("Blocked");
    expect(item(2, { "System.Tags": "ui; BLOCKED" }).status).toBe("Blocked");
    expect(item(3, { "System.State": "Blocked" }).status).toBe("Blocked");
    const done = item(4, { "System.State": "Closed", "System.Tags": "blocked" });
    expect([done.blocked, done.status]).toEqual([true, "Done"]);
  });

  it("falls back for unknown states and picks the first size field set", () => {
    const unknown = item(5, { "System.WorkItemType": "Epic", "System.State": "Done", "Microsoft.VSTS.Scheduling.Effort": 5 });
    expect([unknown.category, unknown.points, unknown.functionalArea, unknown.assignedTo])
      .toEqual(["Completed", 5, "(not set)", "Unassigned"]);
    const named = item(6, { "System.AssignedTo": { displayName: "Ana" }, "Custom.FA": " Finance " });
    expect([named.assignedTo, named.functionalArea]).toEqual(["Ana", "Finance"]);
  });
});

describe("filters and summary", () => {
  const items = [
    item(10, { "System.Title": "Checkout flow", "System.AreaPath": "P\\Web", "Microsoft.VSTS.Scheduling.StoryPoints": 3 }),
    item(11, { "System.State": "Closed", "System.AreaPath": "P\\Web\\UI", "Microsoft.VSTS.Scheduling.StoryPoints": 2 }),
    item(12, { "System.State": "Removed", "System.AreaPath": "P\\Website" }),
  ];

  it("matches area subpaths only and searches title or #id", () => {
    expect(applyFilters(items, { areas: ["P\\Web"] }).map((i) => i.id)).toEqual([10, 11]);
    expect(applyFilters(items, { text: "checkout" }).map((i) => i.id)).toEqual([10]);
    expect(applyFilters(items, { text: "#11" }).map((i) => i.id)).toEqual([11]);
  });

  it("excludes removed items from the summary", () => {
    expect(summary(items)).toMatchObject({ items: 2, done: 1, inProgress: 1, points: 5, pointsDone: 2 });
  });
});

describe("sprint helpers", () => {
  it("skips weekends unless the sprint has only weekend days", () => {
    expect(sprintDays("2025-11-14", "2025-11-17")).toEqual(["2025-11-14", "2025-11-17"]);
    expect(sprintDays("2025-11-15", "2025-11-16")).toEqual(["2025-11-15", "2025-11-16"]);
  });

  it("draws the ideal line from the first value to zero", () => {
    const history = [{ date: "2025-11-14", remainingWork: 10 } as Snapshot];
    expect(withIdeal(history, ["2025-11-14", "2025-11-17", "2025-11-18"], "remainingWork")).toEqual([
      { date: "2025-11-14", ideal: 10, actual: 10 },
      { date: "2025-11-17", ideal: 5, actual: undefined },
      { date: "2025-11-18", ideal: 0, actual: undefined },
    ]);
  });

  it("labels and picks the current sprint", () => {
    const its = [
      { path: "P\\R2\\Sprint 1", name: "Sprint 1", start: "2025-11-01", finish: "2025-11-14" },
      { path: "P\\R2\\Sprint 2", name: "Sprint 2", start: "2025-11-17", finish: "2025-11-28" },
    ];
    expect(iterationLabel(its[0], "p\\r2")).toBe("Sprint 1 (Nov 01 - Nov 14)");
    expect(defaultSprint(its, "2025-11-20")).toBe(1);
    expect(defaultSprint(its, "2025-11-15")).toBe(0);
  });
});

describe("kanbanColumns", () => {
  it("orders states by category then process order", () => {
    const items = [
      item(1, { "System.State": "Closed" }), item(2, { "System.WorkItemType": "Bug", "System.State": "Resolved" }),
      item(3, { "System.State": "New" }), item(4, { "System.State": "Active" }),
    ];
    expect(kanbanColumns(items, "state", states)).toEqual(["New", "Active", "Resolved", "Closed"]);
    expect(kanbanColumns(items, "status", states)).toEqual(["To Do", "In Progress", "Resolved", "Done"]);
  });
});
