"use client";

import { useEffect, useState } from "react";

const responses = new Map<string, Promise<unknown>>();
const TOKEN_KEY = "dashboard_session";
let memoryToken: string | null = null;
const unauthorizedListeners = new Set<() => void>();

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

// sessionStorage can throw inside sandboxed iframes, so the token is also kept in memory.
function storedToken(): string | null {
  try {
    return memoryToken ?? window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return memoryToken;
  }
}

export function setToken(token: string | null) {
  memoryToken = token;
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch { /* storage unavailable */ }
}

/** Called whenever the API reports that the session is missing or expired. */
export function onUnauthorized(listener: () => void) {
  unauthorizedListeners.add(listener);
  return () => { unauthorizedListeners.delete(listener); };
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = storedToken();
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(body.error ?? `Request failed (${response.status}).`, response.status);
  return body as T;
}

/** Fetch JSON from our API, memoized per URL for the lifetime of the page. */
export function getJson<T>(url: string): Promise<T> {
  let pending = responses.get(url) as Promise<T> | undefined;
  if (!pending) {
    pending = request<T>(url).catch((error) => {
      responses.delete(url);
      if (error instanceof ApiError && error.status === 401) {
        setToken(null);
        unauthorizedListeners.forEach((listener) => listener());
      }
      throw error;
    });
    responses.set(url, pending);
  }
  return pending;
}

export async function signIn(password: string): Promise<void> {
  const { token } = await request<{ token: string }>("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  setToken(token);
}

export async function signOut(): Promise<void> {
  setToken(null);
  responses.clear();
  await request("/api/logout", { method: "POST" }).catch(() => undefined);
}

export function apiUrl(path: string, params: Record<string, string | string[] | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === 0) continue;
    for (const item of Array.isArray(value) ? value : [value]) query.append(key, String(item));
  }
  return `${path}?${query}`;
}

export function useApi<T>(url: string | null) {
  const [state, setState] = useState<{ url: string | null; data?: T; error?: string }>({ url: null });
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    getJson<T>(url).then(
      (data) => !cancelled && setState({ url, data }),
      (error: Error) => !cancelled && setState({ url, error: error.message }),
    );
    return () => { cancelled = true; };
  }, [url]);
  const current = state.url === url;
  return { data: current ? state.data : undefined, error: current ? state.error : undefined, loading: !!url && !current };
}
