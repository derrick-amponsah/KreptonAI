/** Currencies a shop can use. GHS is the default. Keep in step with CURRENCY_CODES in packages/shared/src/money.ts. */
export const CURRENCIES = [
  { code: "GHS", name: "Ghana cedi", symbol: "GH₵", payable: true },
  { code: "USD", name: "US dollar", symbol: "$", payable: true },
  { code: "GBP", name: "British pound", symbol: "£", payable: false },
  { code: "EUR", name: "Euro", symbol: "€", payable: false },
  { code: "NGN", name: "Nigerian naira", symbol: "₦", payable: true },
  { code: "KES", name: "Kenyan shilling", symbol: "KSh", payable: true },
  { code: "ZAR", name: "South African rand", symbol: "R", payable: true },
  { code: "CAD", name: "Canadian dollar", symbol: "CA$", payable: false },
  { code: "AUD", name: "Australian dollar", symbol: "A$", payable: false },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];
export const DEFAULT_CURRENCY: CurrencyCode = "GHS";

export const currencyInfo = (code: string) => CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];

/** "GH₵ 1,250.00". Works from minor units (pesewas, cents) so nothing is rounded on the way. */
export function formatMoney(amountMinor: string | number | bigint | null | undefined, currency: string = DEFAULT_CURRENCY, opts: { compact?: boolean } = {}) {
  if (amountMinor === null || amountMinor === undefined || amountMinor === "") return "—";
  const minor = BigInt(amountMinor);
  const neg = minor < 0n;
  const abs = neg ? -minor : minor;
  const whole = (abs / 100n).toLocaleString("en-GH");
  const frac = (abs % 100n).toString().padStart(2, "0");
  const sym = currencyInfo(currency).symbol;
  const body = opts.compact && frac === "00" ? whole : `${whole}.${frac}`;
  return `${neg ? "−" : ""}${sym}${sym.length > 1 && /[A-Za-z]$/.test(sym) ? " " : ""}${body}`;
}

/** Turns what someone typed ("12.5", "1,250") into minor units, or null if it isn't a number. */
export function parseMajor(input: string): bigint | null {
  const t = input.replace(/[, ]/g, "").trim();
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const [w, f = ""] = t.split(".");
  return BigInt(w!) * 100n + BigInt(f.padEnd(2, "0") || "0");
}
