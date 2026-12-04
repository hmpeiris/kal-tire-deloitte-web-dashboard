import "server-only";

import { TtlCache } from "./cache";
import { iterationFolders, toWorkItem } from "./metrics";
import type { ItemsResponse, Iteration, IterationsResponse, StateCategories } from "./types";

export class AdoError extends Error {}

export const DEFAULT_SPRINT_ROOT = "D365-Canada Phase 2\\Project Delivery\\Customer 360\\Release 2";
export const DEFAULT_FUNCTIONAL_AREAS = "CMS, DAM";

const FIELDS = [
  "System.Id", "System.Title", "System.WorkItemType", "System.State", "System.AssignedTo",
  "System.IterationPath", "System.AreaPath", "System.Tags", "Microsoft.VSTS.CMMI.Blocked", "System.Parent",
  "System.BoardColumn", "System.ChangedDate", "Microsoft.VSTS.Common.Priority",
  "Microsoft.VSTS.Scheduling.OriginalEstimate", "Microsoft.VSTS.Scheduling.RemainingWork",
  "Microsoft.VSTS.Scheduling.CompletedWork", "Microsoft.VSTS.Scheduling.StoryPoints",
  "Microsoft.VSTS.Scheduling.Effort", "Microsoft.VSTS.Scheduling.Size",
];

interface Config {
  organizationUrl: string;
  project: string;
  projectUrl: string;
  pat: string;
}

function config(): Config {
  const url = (process.env.ADO_ORG ?? "").trim().replace(/\/+$/, "");
  const project = (process.env.ADO_PROJECT ?? "").trim();
  const pat = (process.env.ADO_PAT ?? "").trim();
  if (!url || !project || !pat) {
    throw new AdoError("The server is missing ADO_ORG, ADO_PROJECT or ADO_PAT. Set them in the Vercel project settings.");
  }
  let parts: URL;
  try {
    parts = new URL(url);
  } catch {
    throw new AdoError("ADO_ORG must be https://dev.azure.com/ORG or https://ORG.visualstudio.com.");
  }
  const cloud = (parts.hostname === "dev.azure.com" && /^\/[A-Za-z0-9_-]+$/.test(parts.pathname))
    || (/^[A-Za-z0-9_-]+\.visualstudio\.com$/.test(parts.hostname) && parts.pathname === "/");
  if (parts.protocol !== "https:" || !cloud || parts.username || parts.password || parts.port || parts.search || parts.hash) {
    throw new AdoError("ADO_ORG must be https://dev.azure.com/ORG or https://ORG.visualstudio.com.");
  }
  return { organizationUrl: url, project, projectUrl: `${url}/${encodeURIComponent(project)}`, pat };
}

export function wiqlQuote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

async function request<T = Record<string, unknown>>(
  method: "GET" | "POST", path: string, { body, params }: { body?: unknown; params?: Record<string, string> } = {},
): Promise<T> {
  const { projectUrl, pat } = config();
  const query = new URLSearchParams({ "api-version": "7.1", ...params });
  let response: Response;
  try {
    response = await fetch(`${projectUrl}/_apis/wit${path}?${query}`, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from(`:${pat}`).toString("base64")}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    throw new AdoError(`ADO request failed (${(error as Error).name}).`);
  }
  if ([203, 302, 401].includes(response.status)) {
    throw new AdoError("ADO rejected the credentials. Check the PAT, its expiry and Work Items (Read) scope.");
  }
  if (!response.ok) {
    let message = response.statusText;
    try {
      message = String((await response.json()).message ?? message);
    } catch { /* keep status text */ }
    throw new AdoError(`ADO HTTP ${response.status}: ${message.replaceAll(pat, "[redacted]").slice(0, 1000)}`);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new AdoError("ADO returned invalid JSON (often an expired or invalid PAT).");
  }
}

interface FieldDefinition { referenceName: string; name: string }

/** Match a field by reference name or display name, ignoring case and spaces. */
export function findField(fields: FieldDefinition[], wanted: string): string | null {
  const key = (value: string) => value.replace(/\s+/g, "").toLocaleLowerCase();
  return fields.find((field) => [field.referenceName, field.name].some((v) => key(v ?? "") === key(wanted)))
    ?.referenceName ?? null;
}

const fieldsCache = new TtlCache<{ available: string[]; functionalArea: string | null }>(3_600_000);
const statesCache = new TtlCache<[string, string][]>(3_600_000);
const iterationsCache = new TtlCache<IterationsResponse>(900_000);
const itemsCache = new TtlCache<ItemsResponse>(300_000, 100);
const snapshotCache = new TtlCache<ItemsResponse>(86_400_000, 1000);

function fields() {
  return fieldsCache.get("fields", async () => {
    const { value } = await request<{ value: FieldDefinition[] }>("GET", "/fields");
    const known = new Set(value.map((field) => field.referenceName));
    const functionalArea = findField(value, process.env.ADO_FUNCTIONAL_AREA_FIELD || "Functional Area");
    return { available: [...FIELDS.filter((name) => known.has(name)), ...(functionalArea ? [functionalArea] : [])], functionalArea };
  });
}

async function stateCategories(types: string[]): Promise<StateCategories> {
  const entries = await Promise.all(types.map(async (type) => [type, await statesCache.get(type, async () => {
    const { value } = await request<{ value: { name: string; category?: string }[] }>(
      "GET", `/workitemtypes/${encodeURIComponent(type)}/states`,
    );
    return value.map((state): [string, string] => [state.name, state.category ?? "InProgress"]);
  })] as const));
  return Object.fromEntries(entries);
}

interface ClassificationNode {
  name: string;
  attributes?: { startDate?: string; finishDate?: string };
  children?: ClassificationNode[];
}

export function iterations(notBefore = 0): Promise<IterationsResponse> {
  return iterationsCache.get("iterations", async () => {
    const { projectUrl } = config();
    const [root, { functionalArea }] = await Promise.all([
      request<ClassificationNode>("GET", "/classificationnodes/iterations", { params: { $depth: "14" } }),
      fields(),
    ]);
    const found: Iteration[] = [];
    const visit = (node: ClassificationNode, parent: string) => {
      const path = parent ? `${parent}\\${node.name}` : node.name;
      if (parent) {
        found.push({
          path, name: node.name,
          start: node.attributes?.startDate?.slice(0, 10) ?? null,
          finish: node.attributes?.finishDate?.slice(0, 10) ?? null,
        });
      }
      node.children?.forEach((child) => visit(child, path));
    };
    visit(root, "");
    found.sort((a, b) => (a.start ?? "").localeCompare(b.start ?? "") || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const folders = iterationFolders(found);
    const preferred = (process.env.ADO_SPRINT_ROOT || DEFAULT_SPRINT_ROOT).trim().replace(/^\\+|\\+$/g, "").toLocaleLowerCase();
    return {
      iterations: found,
      folders,
      sprintRoot: folders.find((path) => path.toLocaleLowerCase() === preferred) ?? folders[0] ?? "",
      functionalAreaField: functionalArea,
      defaultFunctionalAreas: (process.env.ADO_DEFAULT_FUNCTIONAL_AREAS ?? DEFAULT_FUNCTIONAL_AREAS)
        .split(",").map((area) => area.trim()).filter(Boolean),
      projectUrl,
    };
  }, notBefore);
}

async function loadItems(paths: string[], asOf?: Date): Promise<ItemsResponse> {
  const { project } = config();
  const where = paths.map((path) => `[System.IterationPath] UNDER ${wiqlQuote(path)}`).join(" OR ");
  let query = `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = ${wiqlQuote(project)} AND (${where})`;
  if (asOf) query += ` ASOF '${asOf.toISOString().slice(0, 19)}Z'`;
  const result = await request<{ workItems?: { id: number }[] }>("POST", "/wiql", { body: { query }, params: { $top: "20000" } });
  const ids = (result.workItems ?? []).map((item) => item.id);
  const { available, functionalArea } = await fields();

  const batches: Promise<{ value: ({ id: number; fields: Record<string, unknown> } | null)[] }>[] = [];
  for (let offset = 0; offset < ids.length; offset += 200) {
    batches.push(request("POST", "/workitemsbatch", {
      body: {
        ids: ids.slice(offset, offset + 200), fields: available, errorPolicy: "Omit",
        ...(asOf ? { asOf: asOf.toISOString() } : {}),
      },
    }));
  }
  const raw = (await Promise.all(batches)).flatMap((batch) => batch.value.filter((item) => item !== null));
  const types = [...new Set(raw.map((item) => String(item.fields["System.WorkItemType"] ?? "")))].filter(Boolean).sort();
  const states = await stateCategories(types);
  return { items: raw.map((item) => toWorkItem(item, states, functionalArea)), states };
}

export function iterationItems(paths: string[], asOf?: Date, notBefore = 0): Promise<ItemsResponse> {
  if (!paths.length) return Promise.resolve({ items: [], states: {} });
  const key = JSON.stringify([paths, asOf?.toISOString() ?? null]);
  return (asOf ? snapshotCache : itemsCache).get(key, () => loadItems(paths, asOf), notBefore);
}
