/** Helpers shared by Messages and Customers: contact parsing, names, dates. */

export const isEmail = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.trim());

/** "024 123 4567", "+233 24 123 4567" -> "233241234567" (wa.me digits), or null if it is not a phone number. */
export function whatsappNumber(c: string | undefined | null): string | null {
  if (!c) return null;
  const digits = c.replace(/[^\d+]/g, "");
  if (!/^\+?\d{9,15}$/.test(digits)) return null;
  if (digits.startsWith("+")) return digits.slice(1);
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) return `233${digits.slice(1)}`;
  return digits;
}

/** The key that groups someone's orders and messages: phone digits, else lowercase email, else the raw text. */
export function contactKey(c: string | undefined | null): string {
  const v = (c ?? "").trim();
  if (!v) return "";
  if (isEmail(v)) return v.toLowerCase();
  return whatsappNumber(v) ?? v.toLowerCase();
}

export const whatsappLink = (digits: string, text?: string) => `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
export const mailtoLink = (email: string, subject?: string, body?: string) => {
  const q = [subject ? `subject=${encodeURIComponent(subject)}` : "", body ? `body=${encodeURIComponent(body)}` : ""].filter(Boolean).join("&");
  return `mailto:${email}${q ? `?${q}` : ""}`;
};

export const firstName = (name: string | undefined) => (name ?? "").trim().split(/\s+/)[0] || "there";

export function initials(name: string | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const a = parts[0]![0] ?? "";
  const b = parts.length > 1 ? parts[parts.length - 1]![0] ?? "" : "";
  return (a + b).toUpperCase();
}

export function timeAgo(iso: string, now = Date.now()) {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
