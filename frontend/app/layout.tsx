import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Factory Attendance",
  description: "Factory operations and worker attendance management",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
