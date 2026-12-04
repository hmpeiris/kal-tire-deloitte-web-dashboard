"use client";

import { useEffect, useState } from "react";

const responses = new Map<string, Promise<unknown>>();

export class ApiError extends Error {}

/** Fetch JSON from our API, memoized per URL for the lifetime of the page. */
export function getJson<T>(url: string): Promise<T> {
  let pending = responses.get(url) as Promise<T> | undefined;
  if (!pending) {
    pending = fetch(url, { credentials: "same-origin" }).then(async (response) => {
      if (response.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
      }
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new ApiError(body.error ?? `Request failed (${response.status}).`);
      return body as T;
    });
    responses.set(url, pending);
    pending.catch(() => responses.delete(url));
  }
  return pending;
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
