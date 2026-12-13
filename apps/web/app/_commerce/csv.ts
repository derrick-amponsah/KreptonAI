/** Small CSV helpers shared by Products (import) and Orders (export). RFC 4180 quoting. */

export function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((r) => r.map((cell) => {
      const s = String(cell ?? "");
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(","))
    .join("\r\n");
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  // BOM so Excel opens cedi amounts and names with accents correctly.
  const blob = new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** "45", "45.5", "GHS 1,200.00" -> minor units (pesewas). Null if not a positive amount. */
export function cedisToMinor(input: string): bigint | null {
  const cleaned = input.replace(/ghs|gh₵|₵|,|\s/gi, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const minor = BigInt(whole!) * 100n + BigInt((frac + "00").slice(0, 2));
  return minor > 0n ? minor : null;
}

/** Minor units -> "45.50" for an input field. */
export function minorToCedis(minor: string | number | bigint): string {
  const n = BigInt(minor);
  return `${n / 100n}.${(n % 100n).toString().padStart(2, "0")}`;
}
