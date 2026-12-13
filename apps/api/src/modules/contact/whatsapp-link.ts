/** Normalises a Ghana number to international form, e.g. 024 555 0123 -> 233245550123. */
export function toInternational(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.startsWith("233")) return d;
  if (d.startsWith("0")) return `233${d.slice(1)}`;
  return d;
}

/** Click-to-chat link for a VERIFIED number only (KRE-ENQ-02). */
export function whatsappLink(phone: string, message?: string): string {
  const base = `https://wa.me/${toInternational(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
