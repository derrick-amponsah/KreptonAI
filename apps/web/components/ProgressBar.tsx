/** Animated progress fill (setup guide, welcome questions). */
export function ProgressBar({ value, height = 8 }: { value: number; height?: number }) {
  return (
    <div role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}
      style={{ height, borderRadius: 999, background: "var(--bg-subtle)", overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${value * 100}%`, background: "var(--brand)", borderRadius: 999, transition: "width .8s ease-in-out" }} />
    </div>
  );
}
