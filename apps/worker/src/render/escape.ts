const MAP: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Escapes owner- and AI-written text before it goes into published HTML. */
export const esc = (s: string | undefined | null) => (s ?? "").replace(/[&<>"']/g, (c) => MAP[c]);
