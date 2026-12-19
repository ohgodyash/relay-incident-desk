import type { Change, Incident, Report } from "../shared/incidents.ts";

async function request<T>(
  method: string,
  path = "",
  data?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/incidents" + path, {
      method,
      headers: data ? { "Content-Type": "application/json" } : {},
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error(
      "Could not reach Relay. Check your connection and refresh before retrying.",
    );
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    throw new Error(
      body?.error || "Unexpected server response. Refresh and try again.",
    );
  }
  return body as T;
}

export const api = {
  list: () => request<Incident[]>("GET"),
  create: (report: Report) => request<Incident>("POST", "", report),
  update: (id: string, change: Change) =>
    request<Incident>("PATCH", "/" + id, change),
  remove: (item: Incident) =>
    request<void>("DELETE", "/" + item.id, { version: item.version }),
};
