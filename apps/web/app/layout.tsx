import "./globals.css";
import type { ReactNode } from "react";
import { themeBootScript } from "@/lib/theme-boot";

export const metadata = { title: "Krepton AI", description: "Build, publish and run your business website." };
export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#EFECE6" },
    { media: "(prefers-color-scheme: dark)", color: "#141015" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-theme is set by the boot script before React hydrates, hence suppressHydrationWarning.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
