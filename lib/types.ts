export const CATEGORY_ORDER = ["Proposed", "InProgress", "Resolved", "Completed", "Removed"] as const;
export type Category = (typeof CATEGORY_ORDER)[number];

export const STATUS_ORDER = ["To Do", "In Progress", "Blocked", "Resolved", "Done", "Removed"] as const;
export type Status = (typeof STATUS_ORDER)[number];

export const STATUS_COLORS: Record<Status, string> = {
  "To Do": "#B0B7C3",
  "In Progress": "#FF6900",
  Blocked: "#D93025",
  Resolved: "#F2B134",
  Done: "#2E9E5B",
  Removed: "#D9D9D9",
};

export const NOT_SET = "(not set)";

export interface Iteration {
  path: string;
  name: string;
  /** YYYY-MM-DD */
  start: string | null;
  /** YYYY-MM-DD */
  finish: string | null;
}

export interface WorkItem {
  id: number;
  title: string;
  type: string;
  state: string;
  assignedTo: string;
  iteration: string;
  area: string;
  tags: string;
  parent: number | null;
  boardColumn: string | null;
  changed: string | null;
  priority: number | null;
  originalEstimate: number | null;
  remainingWork: number | null;
  completedWork: number | null;
  points: number | null;
  functionalArea: string;
  category: Category;
  blocked: boolean;
  status: Status;
}

/** Work item type -> ordered [state, category] pairs from the process definition. */
export type StateCategories = Record<string, [string, string][]>;

export interface IterationsResponse {
  iterations: Iteration[];
  folders: string[];
  sprintRoot: string;
  functionalAreaField: string | null;
  /** Names searched for the functional area field, shown when it is not found. */
  functionalAreaNames: string[];
  defaultFunctionalAreas: string[];
  projectUrl: string;
}

export interface ItemsResponse {
  items: WorkItem[];
  states: StateCategories;
}
