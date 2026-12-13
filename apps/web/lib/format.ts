import { formatMoney } from "./currency";

/** Kept for existing screens; new code should import formatMoney from "./currency". */
export function formatMinor(amountMinor: string | number | bigint, currency: string) {
  return formatMoney(amountMinor, currency);
}
export { formatMoney };
