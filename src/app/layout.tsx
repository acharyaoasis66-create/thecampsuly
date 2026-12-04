import type { Metadata } from "next";
import "./globals.css";
import "./campusly.css";

export const metadata: Metadata = {
  title: "Campusly — Your people. Your place.",
  description: "Meet students, share what you are making, and find your place in the campus community.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
