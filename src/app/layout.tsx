import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Professor™ | Coming soon",
  description: "Professor Cure is preparing its online store."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
