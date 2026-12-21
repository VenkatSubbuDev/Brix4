import type { Metadata, Viewport } from "next";
import { Manrope, Space_Grotesk } from "next/font/google";
import { KeyboardFix } from "@/components/keyboard-fix";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"]
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"]
});

const description =
  "Keep every buyer, owner and listing in one place. Brix4 tells you who to call today and lets you share listings on WhatsApp in one tap.";

// Icons and the share image come from app/icon.png, apple-icon.png, favicon.ico and opengraph-image.png.
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_ROOT_DOMAIN?.startsWith("localhost")
      ? `http://${process.env.NEXT_PUBLIC_ROOT_DOMAIN}`
      : `https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "brix4.com"}`
  ),
  title: "Brix4 — CRM for property brokers",
  description,
  applicationName: "Brix4",
  openGraph: { type: "website", siteName: "Brix4", title: "Brix4 — CRM for real estate brokers", description, locale: "en_IN" },
  twitter: { card: "summary_large_image" },
  ...(process.env.NEXT_PUBLIC_APP_ENV === "qa" ? { robots: { index: false, follow: false } } : {}),
  // Google Search Console / Bing Webmaster Tools "HTML tag" verification codes, set in Vercel env.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } : undefined
  }
};

// Phones: the page shrinks when the keyboard opens, so fields near the bottom can scroll above it.
export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-content" };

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
        <KeyboardFix />
        {process.env.NEXT_PUBLIC_APP_ENV === "qa" ? (
          <div className="bg-amber-700 py-0.5 text-center text-xs font-semibold text-white">TEST SITE · test data only</div>
        ) : null}
        <div className="min-h-screen bg-[color:var(--background)] text-[color:var(--foreground)]">
          {children}
        </div>
      </body>
    </html>
  );
}
