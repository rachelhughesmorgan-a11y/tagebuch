import type { Metadata } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";
import AppShell from "@/components/AppShell";
import AuthGate from "@/components/AuthGate";
import "./globals.css";

const sans = Instrument_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const serif = Newsreader({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Tagebuch",
  description: "Ein Tagebuch auf Deutsch, jeden Tag ein bisschen besser.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <AuthGate>
          <AppShell>{children}</AppShell>
        </AuthGate>
      </body>
    </html>
  );
}
