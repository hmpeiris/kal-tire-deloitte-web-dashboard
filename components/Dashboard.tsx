"use client";

import { useEffect, useMemo, useState } from "react";

import { BoardTab, ChartsTab, ItemsTab, OverviewTab, PeopleTab, VelocityTab, type TabContext } from "./tabs";
import LoginForm from "./LoginForm";
import { MultiSelect, Notice, Select, Spinner } from "./ui";
import { apiUrl, onUnauthorized, signOut, useApi } from "@/lib/client";
import { active, applyFilters, defaultSprint, formatDay, iterationLabel, iterationsUnder, localDay } from "@/lib/metrics";
import { NOT_SET, type ItemsResponse, type IterationsResponse } from "@/lib/types";

const TABS = {
  Overview: OverviewTab,
  People: PeopleTab,
  "Burndown & burnup": ChartsTab,
  "Kanban board": BoardTab,
  Velocity: VelocityTab,
  "Work items": ItemsTab,
} as const;
type Tab = keyof typeof TABS;

const sortText = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
const keep = (values: string[], allowed: string[]) => values.filter((v) => allowed.includes(v));

export default function Dashboard() {
  const [needsLogin, setNeedsLogin] = useState(false);
  useEffect(() => onUnauthorized(() => setNeedsLogin(true)), []);
  return needsLogin
    ? <LoginForm onSignedIn={() => setNeedsLogin(false)} />
    : <SignedInDashboard onSignOut={() => void signOut().then(() => setNeedsLogin(true))} />;
}

function SignedInDashboard({ onSignOut }: { onSignOut: () => void }) {
  const [refresh, setRefresh] = useState(0);
  const [sprintRoot, setSprintRoot] = useState<string | null>(null);
  const [sprintPath, setSprintPath] = useState<string | null>(null);
  const [skipWeekends, setSkipWeekends] = useState(true);
  // null until the user changes it, so the server's default functional areas apply.
  const [functionalAreas, setFunctionalAreas] = useState<string[] | null>(null);
  const [people, setPeople] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [showRemoved, setShowRemoved] = useState(false);
  const [tab, setTab] = useState<Tab>("Overview");

  const meta = useApi<IterationsResponse>(apiUrl("/api/iterations", { refresh }));
  const root = sprintRoot ?? meta.data?.sprintRoot ?? "";
  const iterations = useMemo(() => (meta.data ? iterationsUnder(meta.data.iterations, root) : []), [meta.data, root]);
  const sprint = iterations.find((it) => it.path === sprintPath) ?? iterations[defaultSprint(iterations, localDay())];
  const loaded = useApi<ItemsResponse>(sprint ? apiUrl("/api/items", { path: sprint.path, refresh }) : null);
  const loadedAt = useMemo(() => (loaded.data ? new Date() : null), [loaded.data]);

  const items = useMemo(() => loaded.data?.items ?? [], [loaded.data]);
  const options = useMemo(() => {
    const functional = sortText(items.map((i) => i.functionalArea).filter((a) => a !== NOT_SET));
    return {
      functionalAreas: items.some((i) => i.functionalArea === NOT_SET) ? [...functional, NOT_SET] : functional,
      people: sortText(items.map((i) => i.assignedTo)),
      types: sortText(items.map((i) => i.type)),
      areas: sortText(items.map((i) => i.area).filter(Boolean)),
    };
  }, [items]);
  const scope = useMemo(() => ({
    functionalAreas: functionalAreas !== null ? keep(functionalAreas, options.functionalAreas)
      : options.functionalAreas.filter((option) => (meta.data?.defaultFunctionalAreas ?? [])
        .some((area) => area.toLowerCase() === option.toLowerCase())),
    people: keep(people, options.people),
    types: keep(types, options.types),
    areas: keep(areas, options.areas),
  }), [functionalAreas, people, types, areas, options, meta.data]);
  const filtered = useMemo(() => applyFilters(items, scope), [items, scope]);
  const visible = useMemo(() => (showRemoved ? filtered : active(filtered)), [filtered, showRemoved]);

  const hasFunctionalArea = !!meta.data?.functionalAreaField;
  const ctx: TabContext | null = sprint && loaded.data && meta.data ? {
    sprint, iterations, filtered, visible, states: loaded.data.states, scope, projectUrl: meta.data.projectUrl,
    hasFunctionalArea, skipWeekends, refresh,
  } : null;
  const Current = TABS[tab];

  return (
    <div className="layout">
      <aside className="sidebar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kaltire-x-deloitte.png" alt="Kal Tire x Deloitte" className="logo" />
        <h2>Sprint</h2>
        {meta.data && (
          <>
            <Select
              label="Sprint iteration path" value={root}
              options={meta.data.folders.map((f) => ({ value: f, label: f }))}
              onChange={(value) => { setSprintRoot(value); setSprintPath(null); }}
            />
            {iterations.length > 0 && sprint && (
              <Select
                label="Sprint" value={sprint.path}
                options={iterations.map((it) => ({ value: it.path, label: iterationLabel(it, root) }))}
                onChange={setSprintPath}
              />
            )}
            <label className="check">
              <input type="checkbox" checked={skipWeekends} onChange={(e) => setSkipWeekends(e.target.checked)} />
              <span>Exclude weekends from charts</span>
            </label>
          </>
        )}
        <h2>Filters</h2>
        <MultiSelect
          label="Functional area" options={options.functionalAreas} value={scope.functionalAreas} onChange={setFunctionalAreas}
          disabled={!hasFunctionalArea}
          placeholder={hasFunctionalArea ? "All" : meta.data ? "Field not found in ADO" : "Loading…"}
          help={hasFunctionalArea ? `ADO field: ${meta.data?.functionalAreaField}`
            : !meta.data ? undefined
            : `No work item field named ${(meta.data?.functionalAreaNames ?? []).map((n) => `'${n}'`).join(" or ")} was found. `
              + "Set ADO_FUNCTIONAL_AREA_FIELD to its display or reference name (e.g. Custom.FunctionalArea)."}
        />
        <MultiSelect label="People" options={options.people} value={scope.people} onChange={setPeople} />
        <MultiSelect label="Work item types" options={options.types} value={scope.types} onChange={setTypes} />
        <MultiSelect label="Area paths" options={options.areas} value={scope.areas} onChange={setAreas} />
        <label className="check">
          <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} />
          <span>Include Removed items in tables and board</span>
        </label>
        <div className="sidebar-actions">
          <button type="button" className="button" onClick={() => setRefresh(Date.now())} title="Reload data from ADO">
            Refresh data
          </button>
          <button type="button" className="button secondary" onClick={onSignOut}>Sign out</button>
        </div>
      </aside>

      <main className="main">
        <h1>Sprint development dashboard</h1>
        {meta.error ? <Notice kind="error">{meta.error}</Notice>
          : !meta.data ? <Spinner text="Loading sprints…" />
          : !meta.data.folders.length ? <Notice kind="warning">This project has no iterations.</Notice>
          : !sprint ? <Notice kind="warning">No sprints under this iteration path.</Notice>
          : loaded.error ? <Notice kind="error">{loaded.error}</Notice>
          : !ctx ? <Spinner text="Loading work items…" />
          : (
            <>
              <p className="caption">
                <strong>{sprint.path}</strong>
                {sprint.start && sprint.finish && ` · ${formatDay(sprint.start)} – ${formatDay(sprint.finish, true)}`}
                {` · ${visible.length} work items · loaded ${loadedAt?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
              </p>
              <nav className="tabs" role="tablist">
                {(Object.keys(TABS) as Tab[]).map((name) => (
                  <button
                    type="button" key={name} role="tab" aria-selected={tab === name}
                    className={tab === name ? "active" : ""} onClick={() => setTab(name)}
                  >
                    {name}
                  </button>
                ))}
              </nav>
              <section className="tab-panel" key={`${sprint.path}|${tab}`}>
                <Current ctx={ctx} />
              </section>
            </>
          )}
      </main>
    </div>
  );
}
