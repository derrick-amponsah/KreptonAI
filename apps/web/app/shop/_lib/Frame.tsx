import type { ReactNode } from "react";
import s from "./shop.module.css";

/** The phone column every shopper screen sits in; centred as a card on wider screens. */
export function Frame({ children }: { children: ReactNode }) {
  // Shoppers always get the light storefront, whatever theme the merchant picked in the app.
  return <div className={s.frame} data-theme="light"><main className={s.page}>{children}</main></div>;
}
