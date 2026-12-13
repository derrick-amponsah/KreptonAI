// Writes the host -> release map that the edge router reads (PUB-05).
// Adapt the two calls to your CDN's key-value API.
const API = process.env.EDGE_KV_API_URL;
const TOKEN = process.env.EDGE_KV_API_TOKEN;

async function call(method: "PUT" | "DELETE", key: string, value?: object) {
  if (!API) throw new Error("EDGE_KV_API_URL is not set");
  const res = await fetch(`${API}/values/${encodeURIComponent(key)}`, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: value ? JSON.stringify(value) : undefined,
  });
  if (!res.ok) throw new Error(`Edge KV ${method} ${key} failed with ${res.status}`);
}

export const setHost = (host: string, value: { projectId: string; releaseId: string; snapshotKey: string }) => call("PUT", `host:${host}`, value);
export const removeHost = (host: string) => call("DELETE", `host:${host}`);

/** Confirms the edge now serves the release by reading it back through the public edge. */
export async function edgeServes(host: string, releaseId: string): Promise<boolean> {
  const res = await fetch(`https://${host}/_krepton/release`, { headers: { "cache-control": "no-cache" } });
  return res.ok && (await res.text()).trim() === releaseId;
}
