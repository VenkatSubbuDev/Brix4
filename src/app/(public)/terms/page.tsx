import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_UPDATED, SUPPORT_EMAIL } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of use · Brix4" };

const terms: [string, string][] = [
  ["Using Brix4", "Brix4 is software for property brokers and their teams to manage leads, listings and follow-ups. By creating an account you agree to these terms. You must be 18 or older and use Brix4 for lawful real-estate work."],
  ["Your account", "Keep your password safe. The agency owner controls who is on the team and is responsible for what the team does in Brix4."],
  ["Your data", "Leads, listings and notes you add belong to your agency. You confirm you have the right to store them and to contact those people, including under India's telecom and data protection rules (for example, respecting Do Not Disturb preferences). We only use your data to run Brix4."],
  ["Agent sites", "Listings you mark public appear on your agent site. You are responsible for them being accurate and, where required, RERA-registered. We may remove listings that are misleading or unlawful."],
  ["Plans and payment", "During the pilot Brix4 is free. Paid plans, when introduced, are billed in advance and renew until cancelled. If a payment is overdue we may pause the account; your data stays safe and comes back when the account is active again."],
  ["Acceptable use", "Don't send spam, upload malware, try to access other agencies' data, or resell Brix4 without our written permission."],
  ["Availability", "We work to keep Brix4 running and backed up, but it is provided as is. We are not liable for lost deals or indirect losses. Our total liability is limited to the fees you paid in the last three months."],
  ["Closing your account", "You can stop using Brix4 at any time. Ask us to export or delete your agency's data. We may close accounts that break these terms."],
  ["Changes", "We may update these terms and will tell account owners about important changes by email or in the app."],
  ["Law", "These terms are governed by the laws of India."]
];

export default function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Terms of use</h1>
      <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">Last updated {LEGAL_UPDATED}</p>
      <div className="mt-8 space-y-6">
        {terms.map(([title, body]) => (
          <section key={title} className="space-y-1.5 text-sm leading-relaxed">
            <h2 className="font-heading text-lg font-semibold">{title}</h2>
            <p>{body}</p>
          </section>
        ))}
        <p className="text-sm">
          See also our{" "}
          <Link href="/privacy" className="text-[color:var(--brand)]">
            privacy policy
          </Link>
          . Questions:{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[color:var(--brand)]">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </div>
    </main>
  );
}
