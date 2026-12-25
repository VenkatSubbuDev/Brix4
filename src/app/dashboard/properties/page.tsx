import Link from "next/link";
import { ExternalLink, Globe, Plus } from "lucide-react";
import { formatINR } from "@/lib/format";
import { AvailabilityButtons } from "@/components/properties/availability-buttons";
import { getOrgProfile } from "@/lib/org";
import { setAvailability } from "@/lib/properties/actions";
import { availabilityState } from "@/lib/properties/availability";
import { propertyLabel } from "@/lib/properties/constants";
import { listProperties } from "@/lib/properties/queries";
import { getSession } from "@/lib/session";
import { agentSiteUrl } from "@/lib/site";

const TABS = [
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
  { value: "sold", label: "Sold" },
  { value: "rented", label: "Rented" },
  { value: "all", label: "All" }
];

export default async function PropertiesPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string; kind?: string; q?: string }>;
}) {
  const session = await getSession();
  const params = await searchParams;
  const status = params.status ?? "active";
  const [properties, org] = await Promise.all([
    listProperties(session.org.orgId, { status, kind: params.kind, q: params.q }),
    getOrgProfile(session.org.orgId)
  ]);
  const href = (next: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    const merged = { status, kind: params.kind, q: params.q, ...next };
    Object.entries(merged).forEach(([k, v]) => v && sp.set(k, v));
    return `/dashboard/properties?${sp.toString()}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Properties</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            {properties.length} listing{properties.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {org?.slug ? (
            <a href={agentSiteUrl(org.slug)} target="_blank" rel="noopener noreferrer" className="btn-secondary">
              <Globe className="h-4 w-4" />
              My public site
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
          <Link href="/dashboard/properties/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            Add property
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-x-auto rounded-lg border border-[color:var(--border)] text-sm">
          {TABS.map((t) => (
            <Link
              key={t.value}
              href={href({ status: t.value })}
              className={`whitespace-nowrap px-3 py-1.5 ${status === t.value ? "bg-[color:var(--surface-muted)] font-semibold" : ""}`}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <div className="flex overflow-hidden rounded-lg border border-[color:var(--border)] text-sm">
          {[
            { v: undefined, l: "Sale + rent" },
            { v: "sale", l: "Sale" },
            { v: "rent", l: "Rent" }
          ].map((k) => (
            <Link key={k.l} href={href({ kind: k.v })} className={`px-3 py-1.5 ${params.kind === k.v ? "bg-[color:var(--surface-muted)] font-semibold" : ""}`}>
              {k.l}
            </Link>
          ))}
        </div>
        <form action="/dashboard/properties" className="min-w-[200px] flex-1">
          <input type="hidden" name="status" value={status} />
          {params.kind ? <input type="hidden" name="kind" value={params.kind} /> : null}
          <input name="q" defaultValue={params.q} placeholder="Search title, locality, project" className="input-field py-1.5 text-sm" />
        </form>
      </div>

      {properties.length === 0 ? (
        <section className="surface-panel text-center">
          <p className="font-semibold">No listings here yet.</p>
          <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
            Add the flats, plots and rentals you&apos;re handling. Matching buyers show up on each listing.
          </p>
          <Link href="/dashboard/properties/new" className="btn-primary mt-4 inline-flex">
            Add property
          </Link>
        </section>
      ) : (
        <>
          {/* Phones: cards */}
          <ul className="space-y-2 md:hidden">
            {properties.map((p) => (
              <li key={p.id} className="surface-panel space-y-2 p-3">
                <Link href={`/dashboard/properties/${p.id}`} className="block space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{p.title}</p>
                    <p className="whitespace-nowrap font-semibold">
                      {formatINR(p.price)}
                      {p.listing_kind === "rent" ? "/mo" : ""}
                    </p>
                  </div>
                  <p className="text-sm text-[color:var(--muted-foreground)]">
                    {[p.locality, p.city].filter(Boolean).join(", ")} · {propertyLabel("type", p.property_type)}
                    {p.bedrooms ? ` · ${p.bedrooms} BHK` : ""}
                  </p>
                  <p className="text-xs">
                    <span className="status-pill">{propertyLabel("status", p.status)}</span>
                    {p.status === "available" ? <span className="ml-2 text-[color:var(--muted-foreground)]">{availabilityState(p).label}</span> : null}
                  </p>
                </Link>
                <AvailabilityButtons id={p.id} listing={p} action={setAvailability} />
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <div className="surface-panel hidden overflow-x-auto p-0 md:block">
            <table className="data-table min-w-[900px]">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Locality</th>
                  <th>For</th>
                  <th>Type</th>
                  <th className="text-right">Price</th>
                  <th>Status</th>
                  <th>On Brix4</th>
                  <th>Update</th>
                </tr>
              </thead>
              <tbody>
                {properties.map((p) => (
                  <tr key={p.id}>
                    <td className="font-semibold">
                      <Link href={`/dashboard/properties/${p.id}`} className="hover:text-[color:var(--brand)]">
                        {p.title}
                      </Link>
                    </td>
                    <td>{[p.locality, p.city].filter(Boolean).join(", ")}</td>
                    <td className="text-[color:var(--muted-foreground)]">{p.listing_kind === "rent" ? "Rent" : "Sale"}</td>
                    <td>
                      {propertyLabel("type", p.property_type)}
                      {p.bedrooms ? ` · ${p.bedrooms} BHK` : ""}
                    </td>
                    <td className="whitespace-nowrap text-right font-semibold">
                      {formatINR(p.price)}
                      {p.listing_kind === "rent" ? "/mo" : ""}
                    </td>
                    <td>
                      <span className="status-pill">{propertyLabel("status", p.status)}</span>
                    </td>
                    <td className="text-[color:var(--muted-foreground)]">{p.is_public && p.status === "available" ? "Yes" : "No"}</td>
                    <td>
                      <AvailabilityButtons id={p.id} listing={p} action={setAvailability} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
