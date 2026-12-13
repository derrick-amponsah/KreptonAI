import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

type Variant = "primary" | "secondary" | "plain" | "inverse";

/** Figma component "Button". One primary action per screen. */
export function Button({ variant = "primary", size = "md", className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "lg" }) {
  return <button className={`${styles.btn} ${styles[variant]} ${size === "lg" ? styles.lg : ""} ${className}`} {...rest} />;
}
