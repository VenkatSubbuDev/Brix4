import type { Metadata } from "next";
import { Manrope, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"]
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"]
});

export const metadata: Metadata = {
  title: "Brix4 — CRM for property brokers",
  description:
    "Keep every buyer, owner and listing in one place. Brix4 tells you who to call today and lets you share listings on WhatsApp in one tap."
};

const themeBootScript = `
  (function() {
    try {
      var stored = window.localStorage.getItem('brix4-theme');
      var systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      var theme = stored || (systemDark ? 'dark' : 'light');
      document.documentElement.dataset.theme = theme;
    } catch (error) {
      document.documentElement.dataset.theme = 'light';
    }
  })();
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${manrope.variable} ${spaceGrotesk.variable}`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <div className="min-h-screen bg-[color:var(--background)] text-[color:var(--foreground)]">
          <SiteHeader />
          {children}
        </div>
      </body>
    </html>
  );
}
