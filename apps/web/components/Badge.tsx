type Tone = "success" | "warning" | "info" | "critical" | "neutral";

/** Figma component "Badge". The label always says the status in words. */
export function Badge({ tone, children }: { tone: Tone; children: string }) {
  return (
    <span style={{ background: `var(--${tone}-bg)`, color: `var(--${tone}-text)`, borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 500, whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}
