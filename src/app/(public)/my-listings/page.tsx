import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle, Phone, Plus } from "lucide-react";
import { ConversationList } from "@/components/chat/conversation-list";
import { PortalFooter } from "@/components/portal/portal-footer";
import { AvailabilityButtons } from "@/components/properties/availability-buttons";
import { orgConversations } from "@/lib/chat";
import { formatDate, formatINR, phoneDigits, whatsappUrl } from "@/lib/format";
import { getOwnerAccount, getOwnerListings } from "@/lib/owner";
import { setOwnerAvailability } from "@/lib/owner-actions";
import { availabilityState } from "@/lib/properties/availability";
import { OwnerSetup } from "./owner-setup";

export const metadata: Metadata = { title: "My listings | Brix4", robots: { index: false } };

const OWNER_LIMIT = 3;

export default async function MyListingsPage() {
  const account = await getOwnerAccount();
  if (!account) redirect("/account/login?next=/my-listings");

  if (!account.org) {
    return (
      <main>
        <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">Post your property</h1>
            <p className="mt-1 text-[color:var(--muted-foreground)]">Free for owners: up to {OWNER_LIMIT} live listings. First, how should buyers reach you?</p>
          </div>
          <OwnerSetup next="new" />
        </div>
        <PortalFooter />
      </main>
    );
  }

  const [{ listings, enquiries }, chats] = await Promise.all([getOwnerListings(account.org.id), orgConversations(account.org.id)]);
  const live = listings.filter((l) => l.is_public && l.status === "available").length;
  const titleOf = (id: string | null) => listings.find((l) => l.id === id)?.title ?? "your property";

  return (
    <main>
      <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">My listings</h1>
            <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
              {live} of {OWNER_LIMIT} free live listings · Buyers reach you on {account.org.phone}
            </p>
          </div>
          <Link href="/my-listings/new" className="btn-primary">
            <Plus className="h-4 w-4" /> Add a property
          </Link>
        </div>

        {listings.length === 0 ? (
          <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">
            No listings yet. <Link href="/my-listings/new" className="text-[color:var(--brand)] hover:underline">Add your first property</Link>.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((l) => {
              const featured = l.featured_until && new Date(l.featured_until) > new Date();
              const shown = l.is_public && l.status === "available";
              return (
                <li key={l.id} className="surface-panel space-y-2 p-0">
                  <Link href={`/my-listings/${l.id}`} className="block">
                    <div className="aspect-[16/9] overflow-hidden rounded-t-xl bg-[color:var(--muted)]">
                      {l.media_urls?.[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- listing photos come from Supabase storage
                        <img src={l.media_urls[0]} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[color:var(--muted-foreground)]">Add photos</div>
                      )}
                    </div>
                    <div className="space-y-1 px-4 pt-2">
                      <p className="font-medium">{l.title}</p>
                      <p className="text-sm text-[color:var(--muted-foreground)]">
                        {formatINR(l.price)}
                        {l.listing_kind === "rent" ? "/month" : ""} · {[l.locality, l.city].filter(Boolean).join(", ")}
                      </p>
                      <p className="flex flex-wrap gap-1.5 text-xs">
                        <span className={`rounded-full px-2 py-0.5 ${shown ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"}`}>
                          {availabilityState(l).label}
                        </span>
                        {featured ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-100">Featured</span>
                        ) : null}
                      </p>
                    </div>
                  </Link>
                  <div className="px-4 pb-4">
                    <AvailabilityButtons id={l.id} listing={l} action={setOwnerAvailability} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <section className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">Messages</h2>
          <ConversationList conversations={chats} side="agency" hrefBase="/my-listings/messages" empty="Buyers who sign in can message you about a listing. Their messages show here." />
        </section>

        <section className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">Enquiries</h2>
          {enquiries.length === 0 ? (
            <p className="text-sm text-[color:var(--muted-foreground)]">When a buyer contacts you about a listing, it shows here and in your email.</p>
          ) : (
            <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
              {enquiries.map((e) => {
                const call = phoneDigits(e.phone);
                const wa = whatsappUrl(e.phone, `Hi ${e.full_name}, about "${titleOf(e.property_id)}" on Brix4:`);
                return (
                  <li key={e.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {e.full_name} <span className="text-sm font-normal text-[color:var(--muted-foreground)]">· {e.phone}</span>
                      </p>
                      <p className="text-xs text-[color:var(--muted-foreground)]">
                        {titleOf(e.property_id)} · {formatDate(e.created_at)}
                      </p>
                      {e.note ? <p className="mt-1 text-sm">{e.note}</p> : null}
                    </div>
                    <div className="flex gap-2">
                      {call ? (
                        <a href={`tel:${call}`} className="btn-secondary text-sm">
                          <Phone className="h-4 w-4" /> Call
                        </a>
                      ) : null}
                      {wa ? (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-secondary text-sm">
                          <MessageCircle className="h-4 w-4 text-emerald-600" /> WhatsApp
                        </a>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-heading text-xl font-semibold">Your contact details</h2>
          <OwnerSetup name={account.org.name} phone={account.org.phone} submitLabel="Save" />
        </section>
      </div>
      <PortalFooter />
    </main>
  );
}
