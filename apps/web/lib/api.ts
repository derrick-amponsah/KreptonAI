// Thin client for the Krepton API. The active workspace is sent on every call so the API
// can set the row-level-security context.
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { workspaceId?: string } = {}): Promise<T> {
  const workspaceId = init.workspaceId ?? (typeof window !== "undefined" ? localStorage.getItem("krepton.workspace") ?? "" : "");
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", "x-workspace-id": workspaceId, ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.message ?? "Something went wrong. Try again.");
  return body as T;
}
