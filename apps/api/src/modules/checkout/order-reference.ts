import { randomInt } from "node:crypto";

/** Short, human-friendly order reference, e.g. KR-7F3K9Q. Unique index enforces no clashes. */
export function orderReference(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[randomInt(alphabet.length)];
  return `KR-${s}`;
}
