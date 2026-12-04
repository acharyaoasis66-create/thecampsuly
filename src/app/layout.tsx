import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "theBOOK — Your student life, together",
  description: "A social home for student communities, ideas, and opportunities.",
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
