import "./globals.css";
import type { ReactNode } from "react";
import { themeBootScript } from "@/lib/theme-boot";

export const metadata = { title: "Krepton AI", description: "Build, publish and run your business website." };
export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F3F6EF" },
    { media: "(prefers-color-scheme: dark)", color: "#000F08" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-theme is set by the boot script before React hydrates, hence suppressHydrationWarning.
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&family=JetBrains+Mono:wght@400;500&display=swap" />
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
