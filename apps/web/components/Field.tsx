import { useId, type InputHTMLAttributes } from "react";

/** Figma component "Field": label, input and helper or error text. */
export function Field({ label, helper, error, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; helper?: string; error?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} style={{ display: "grid", gap: 6, fontWeight: 500 }}>
      {label}
      <input id={id} aria-invalid={!!error} aria-describedby={`${id}-help`} {...input}
        style={{ height: 40, padding: "0 12px", borderRadius: 8, font: "inherit", fontWeight: 400, border: `${error ? 1 : 1}px solid ${error ? "var(--critical-text)" : "var(--border)"}` }} />
      {(error || helper) && (
        <span id={`${id}-help`} style={{ fontSize: 12, fontWeight: 500, color: error ? "var(--critical-text)" : "var(--text-secondary)" }}>{error ?? helper}</span>
      )}
    </label>
  );
}
