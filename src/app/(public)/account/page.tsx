import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle, Phone } from "lucide-react";
import { AlertToggle, SignOutButton } from "@/components/portal/account-bits";
import { ConversationList } from "@/components/chat/conversation-list";
import { ListingCard } from "@/components/portal/listing-card";
import { buyerConversations } from "@/lib/chat";
import { PortalFooter } from "@/components/portal/portal-footer";
import { formatDate, formatDateTime, phoneDigits, whatsappUrl } from "@/lib/format";
import { listingsByIds } from "@/lib/portal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My account | Brix4", robots: { index: false } };

type Enquiry = { id: string; property_id: string | null; title: string; agency_name: string; agency_phone: string | null; agency_whatsapp: string | null; created_at: string; visit_at: string | null };
type Search = { id: string; query: string; label: string; alerts: boolean };

export default async function AccountPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const email = (claims?.claims?.email as string | undefined) ?? null;
  if (!claims?.claims?.sub) redirect("/account/login?next=/account");

  const [{ data: enquiries }, { data: short }, { data: searches }] = await Promise.all([
    supabase.from("buyer_enquiries").select("id, property_id, title, agency_name, agency_phone, agency_whatsapp, created_at, visit_at").order("created_at", { ascending: false }).limit(50),
    supabase.from("buyer_shortlist").select("property_id").order("created_at", { ascending: false }),
    supabase.from("buyer_searches").select("id, query, label, alerts").order("created_at", { ascending: false })
  ]);
  const [shortlist, chats] = await Promise.all([listingsByIds((short ?? []).map((r) => r.property_id as string)), buyerConversations(claims.claims.sub)]);

  return (
    <main>
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">My account</h1>
            {email ? <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">{email}</p> : null}
          </div>
          <div className="flex items-center gap-3">
            <Link href="/my-listings" className="btn-secondary text-sm">
              My listings
            </Link>
            <SignOutButton />
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">Messages</h2>
          <ConversationList conversations={chats} side="buyer" hrefBase="/account/messages" empty="Message an agent or owner from any listing; replies show up here and in your email." />
        </section>

        <section className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">My enquiries</h2>
          {(enquiries as Enquiry[] | null)?.length ? (
            <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
              {(enquiries as Enquiry[]).map((e) => {
                const call = phoneDigits(e.agency_phone);
                const wa = whatsappUrl(e.agency_whatsapp, `Hi ${e.agency_name}, I enquired about "${e.title}" on Brix4.`);
                return (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      {e.property_id ? (
                        <Link href={`/property/${e.property_id}`} className="font-medium hover:text-[color:var(--brand)]">
                          {e.title}
                        </Link>
                      ) : (
                        <p className="font-medium">{e.title}</p>
                      )}
                      <p className="text-xs text-[color:var(--muted-foreground)]">
                        {e.agency_name} · {formatDate(e.created_at)}
                      </p>
                      {e.visit_at ? <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Site visit requested for {formatDateTime(e.visit_at)}</p> : null}
                    </div>
                    <div className="flex gap-2">
                      {call ? (
                        <a href={`tel:+${call}`} className="btn-secondary inline-flex items-center gap-1 py-1.5 text-xs">
                          <Phone className="h-3.5 w-3.5" /> Call
                        </a>
                      ) : null}
                      {wa ? (
                        <a href={wa} target="_blank" rel="noreferrer" className="btn-secondary inline-flex items-center gap-1 py-1.5 text-xs">
                          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                        </a>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">Enquiries you send while signed in show up here, with the agent&apos;s number.</p>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">Saved searches</h2>
          {(searches as Search[] | null)?.length ? (
            <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
              {(searches as Search[]).map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <Link href={`/explore${s.query}`} className="font-medium hover:text-[color:var(--brand)]">
                    {s.label}
                  </Link>
                  <AlertToggle id={s.id} on={s.alerts} label={s.label} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">
              Search for homes and tap “Save this search”. We&apos;ll email you once a day when new homes match.
            </p>
          )}
          <p className="text-xs text-[color:var(--muted-foreground)]">
            Remove searches and see what&apos;s new on the{" "}
            <Link href="/saved" className="text-[color:var(--brand)]">
              Saved
            </Link>{" "}
            page.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">Shortlist ({shortlist.length})</h2>
          {shortlist.length ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shortlist.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </ul>
          ) : (
            <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">Tap the heart on any home to keep it here.</p>
          )}
        </section>
      </div>
      <PortalFooter />
    </main>
  );
}
