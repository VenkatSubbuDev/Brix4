import Link from "next/link";
import {
  BadgeCheck,
  BellRing,
  CalendarCheck,
  Globe,
  Handshake,
  Inbox,
  ListOrdered,
  MessageCircle,
  Phone,
  ShieldCheck,
  TrendingUp
} from "lucide-react";
import { CookieSettingsButton } from "@/components/analytics";
import { followUps } from "@/lib/mock-data";
import { JsonLd } from "@/components/json-ld";
import { appUrl, portalUrl } from "@/lib/site";

// The broker landing page: agent.brix4.com/ (rewritten here by src/proxy.ts). brix4.com/ is the property portal.
const TITLE = "Brix4 — Real estate CRM for property brokers and agents in India";
const DESCRIPTION =
  "Free real estate CRM for Indian brokers: lead follow-ups, site visits, listings, WhatsApp sharing, your own agency website and free listing on the Brix4 property portal. Web and Android.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: appUrl("/") },
  openGraph: { title: TITLE, description: DESCRIPTION, url: appUrl("/") }
};

const appJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Brix4",
  url: appUrl("/"),
  applicationCategory: "BusinessApplication",
  applicationSubCategory: "Real estate CRM",
  operatingSystem: "Web, Android",
  description: DESCRIPTION,
  offers: { "@type": "Offer", price: 0, priceCurrency: "INR" },
  publisher: { "@type": "Organization", name: "Brix4", url: portalUrl("/") }
};

const features = [
  {
    title: "Never miss a follow-up",
    description:
      "Every lead gets a next follow-up date. Open Brix4 in the morning and see who is overdue, who is due today and who is coming up.",
    icon: BellRing
  },
  {
    title: "Know which lead to call first",
    description:
      "Leads move through New, Contacted, Visit scheduled and Negotiation, so you can see at a glance who is close to closing.",
    icon: ListOrdered
  },
  {
    title: "Share listings on WhatsApp in one tap",
    description:
      "Pick a few properties that match a buyer's budget and send them as one link. No more forwarding ten photos one by one.",
    icon: MessageCircle
  },
  {
    title: "All your leads in one list",
    description:
      "Leads from 99acres, MagicBricks, Housing and Facebook ads come in by themselves, next to walk-ins and referrals. The same phone number never shows up twice.",
    icon: Inbox
  },
  {
    title: "Site visits that don't slip",
    description:
      "Schedule the visit, get a reminder, and note what the buyer liked or didn't like before you forget.",
    icon: CalendarCheck
  },
  {
    title: "Listed on the Brix4 portal, free",
    description:
      "Public listings show on brix4.com, where buyers call or WhatsApp you directly, plus your own page with only your properties and your number.",
    icon: Globe
  }
];

// The four pillars from the Brix4 logo, each tied to something the product actually does.
const pillars = [
  {
    title: "Trust",
    description: "Your leads belong to your agency. Only your team sees them, and owner numbers and commission stay private.",
    icon: ShieldCheck,
    color: "#1d5fe0"
  },
  {
    title: "Assurance",
    description: "Every lead has a next step. Follow-ups, site visits and reminders, so no enquiry goes cold.",
    icon: BadgeCheck,
    color: "#0e9a83"
  },
  {
    title: "Growth",
    description: "Your own listings site, one-tap WhatsApp sharing and reports on which lead sources actually close.",
    icon: TrendingUp,
    color: "#ea7a0c"
  },
  {
    title: "Partnership",
    description: "Free while we pilot. Tell us what's missing and we build it with you. We grow when you grow.",
    icon: Handshake,
    color: "#6d3fd8"
  }
];

const dueLabel = { overdue: "Overdue", today: "Today", upcoming: "Upcoming" } as const;

export default function AgentsHomePage() {
  const preview = followUps.slice(0, 4);

  return (
    <main>
      <JsonLd data={appJsonLd} />
      <section className="mx-auto grid w-full max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_0.95fr] lg:items-center lg:px-8 lg:py-20">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--brand)]">Four pillars. Endless growth.</p>
          <h1 className="mt-3 max-w-xl text-balance font-heading text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            The CRM for property brokers who run their business on WhatsApp.
          </h1>
          <p className="mt-5 max-w-lg text-pretty text-base leading-7 text-[color:var(--muted-foreground)] sm:text-lg">
            Keep every buyer, owner and listing in one place. Brix4 tells you who to call today, so a lead from 99acres or a
            walk-in never goes cold because you forgot.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="btn-primary">
              Start free
            </Link>
            <Link href="/login" className="btn-secondary">
              Log in
            </Link>
          </div>
          <p className="mt-4 text-sm text-[color:var(--muted-foreground)]">
            Works on your phone and laptop. No card needed.
          </p>
        </div>

        <div className="surface-panel p-0">
          <div className="flex items-center justify-between border-b border-[color:var(--border)] px-5 py-3">
            <p className="font-semibold">Today&apos;s follow-ups</p>
            <span className="text-xs text-[color:var(--muted-foreground)]">Sample data</span>
          </div>
          <ul className="divide-y divide-[color:var(--border)]">
            {preview.map((lead) => (
              <li key={lead.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {lead.name}
                    <span
                      className={`ml-2 text-xs font-medium ${
                        lead.due === "overdue" ? "text-rose-600 dark:text-rose-300" : "text-[color:var(--muted-foreground)]"
                      }`}
                    >
                      {dueLabel[lead.due]} · {lead.dueLabel}
                    </span>
                  </p>
                  <p className="mt-0.5 truncate text-sm text-[color:var(--muted-foreground)]">{lead.requirement}</p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <span className="icon-btn" aria-hidden>
                    <Phone className="h-4 w-4" />
                  </span>
                  <span className="icon-btn text-emerald-600 dark:text-emerald-400" aria-hidden>
                    <MessageCircle className="h-4 w-4" />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="pillars" className="border-t border-[color:var(--border)]">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {pillars.map(({ title, description, icon: Icon, color }) => (
            <div key={title} className="text-center sm:text-left">
              <span
                className="inline-flex h-12 w-12 items-center justify-center rounded-full text-white shadow-sm"
                style={{ backgroundColor: color }}
              >
                <Icon className="h-6 w-6" />
              </span>
              <h3 className="mt-3 font-heading text-lg font-semibold uppercase tracking-wide" style={{ color }}>
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-[color:var(--muted-foreground)]">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="border-t border-[color:var(--border)] bg-[color:var(--surface-muted)]/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="max-w-xl font-heading text-3xl font-semibold tracking-tight">
            Built around what a broker does every day
          </h2>
          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ title, description, icon: Icon }) => (
              <div key={title}>
                <Icon className="h-5 w-5 text-[color:var(--brand)]" />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-[color:var(--muted-foreground)]">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="border-t border-[color:var(--border)]">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <h2 className="font-heading text-3xl font-semibold tracking-tight">Free while we pilot</h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-[color:var(--muted-foreground)]">
              We&apos;re building Brix4 with a small group of brokers. Use it free, tell us what&apos;s missing, and we&apos;ll
              build it. Paid plans come later, and pilot brokers will hear about them first.
            </p>
          </div>
          <div className="surface-panel flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <p className="font-semibold">Pilot plan</p>
              <p className="mt-1 font-heading text-3xl font-semibold">₹0</p>
              <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">Leads, listings, follow-ups and site visits.</p>
            </div>
            <Link href="/register" className="btn-primary justify-center">
              Join the pilot
            </Link>
          </div>
        </div>
      </section>

      <section className="border-t border-[color:var(--border)]">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Looking for a home, not a CRM? Browse listings from Brix4 brokers.
          </p>
          <a href={portalUrl("/explore")} className="text-sm font-semibold text-[color:var(--brand)]">
            Browse homes →
          </a>
        </div>
      </section>

      <footer className="border-t border-[color:var(--border)]">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-5 gap-y-2 px-4 py-6 text-xs text-[color:var(--muted-foreground)] sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} Brix4</span>
          <Link href="/privacy" className="hover:text-[color:var(--foreground)]">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-[color:var(--foreground)]">
            Terms
          </Link>
          <CookieSettingsButton />
        </div>
      </footer>
    </main>
  );
}
