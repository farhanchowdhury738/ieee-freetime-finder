import type { Metadata } from "next";
// @ts-expect-error Next.js handles CSS imports; they have no TypeScript declarations.
import "./globals.css";

export const metadata: Metadata = {
  title: "FreeTime Finder | IEEE AIUB",
  description: "Find available time from weekly course schedules.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
