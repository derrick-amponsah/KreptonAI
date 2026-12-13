export function whatsappUrl(internationalNumber: string, message?: string | null) {
  const base = `https://wa.me/${internationalNumber.replace(/\D/g, "")}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
