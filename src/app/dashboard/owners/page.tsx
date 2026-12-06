import Link from "next/link";
import { MessageCircle, Phone, Search, UserRound } from "lucide-react";
import { formatINR, formatPhone, whatsappUrl } from "@/lib/format";
import { listOwners } from "@/lib/owners";
import { PROPERTY_STATUSES } from "@/lib/properties/constants";
import { getSession } from "@/lib/session";

const statusLabel = (s: string) => PROPERTY_STATUSES.find((x) => x.value === s)?.label ?? s;

export default async function OwnersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await getSession();
  const { q } = await searchParams;
  const owners = await listOwners(session.org.orgId, q);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Owners</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Everyone whose property you hold, from the owner details on your listings. Only your team sees this.
          </p>
        </div>
        <Link href="/dashboard/properties/new" className="btn-primary">
          Add a listing
        </Link>
      </div>

      <form className="flex max-w-md items-center gap-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] px-3 py-2">
        <Search className="h-4 w-4 text-[color:var(--muted-foreground)]" />
        <input name="q" defaultValue={q ?? ""} placeholder="Owner name, phone, project or locality" className="w-full bg-transparent text-sm outline-none" />
      </form>

      {owners.length === 0 ? (
        <section className="surface-panel flex flex-col items-center gap-2 py-10 text-center">
          <UserRound className="h-8 w-8 text-[color:var(--muted-foreground)]" />
          <p className="max-w-sm text-sm text-[color:var(--muted-foreground)]">
            {q ? "No owners match that search." : "No owners yet. Add the owner's name and phone when you add or edit a listing."}
          </p>
        </section>
      ) : (
        <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
          {owners.map((o) => (
            <li key={o.key} className="grid gap-3 px-4 py-3.5 sm:grid-cols-[220px_1fr_auto] sm:items-start">
              <div>
                <p className="font-semibold">{o.name || "Owner"}</p>
                <p className="text-sm text-[color:var(--muted-foreground)]">{formatPhone(o.phone) || "No phone"}</p>
              </div>
              <div className="min-w-0 space-y-1 text-sm">
                {o.listings.map((l) => (
                  <p key={l.id} className="truncate">
                    <Link href={`/dashboard/properties/${l.id}`} className="hover:text-[color:var(--brand)]">
                      {l.title}
                    </Link>
                    <span className="text-[color:var(--muted-foreground)]">
                      {" "}
                      · {formatINR(l.price)}
                      {l.listing_kind === "rent" ? "/mo" : ""} · {[l.locality, l.city].filter(Boolean).join(", ")} · {statusLabel(l.status)}
                    </span>
                  </p>
                ))}
                {o.notes.length ? <p className="text-[color:var(--muted-foreground)]">{o.notes.join(" · ")}</p> : null}
              </div>
              {o.phone ? (
                <div className="flex gap-1.5">
                  <a href={`tel:${o.phone}`} className="icon-btn" aria-label={`Call ${o.name ?? "owner"}`}>
                    <Phone className="h-4 w-4" />
                  </a>
                  <a
                    href={whatsappUrl(o.phone) ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="icon-btn text-emerald-600 dark:text-emerald-400"
                    aria-label={`WhatsApp ${o.name ?? "owner"}`}
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
