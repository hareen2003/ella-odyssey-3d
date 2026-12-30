import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ella Odyssey — 3D Train Journey",
  description: "Drive the famous Sri Lanka blue train from Kandy to Ella in 3D: tea estates, tunnels, the Nine Arches Bridge, gems and sunset. Built with Next.js, React, TypeScript and Three.js.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
