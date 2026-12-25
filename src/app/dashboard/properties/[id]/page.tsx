import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, MessageCircle } from "lucide-react";
import { FeaturePanel } from "@/components/billing/feature-panel";
import { ContactButtons } from "@/components/leads/contact-buttons";
import { AvailabilityButtons } from "@/components/properties/availability-buttons";
import { FloorPlan, ListingPhotos } from "@/components/properties/listing-photos";
import { PropertyForm } from "@/components/properties/property-form";
import { getBilling, getCatalog } from "@/lib/billing/queries";
import { paymentsConfigured } from "@/lib/billing/razorpay";
import { formatINR, whatsappUrl } from "@/lib/format";
import { labelFor } from "@/lib/leads/constants";
import { getOrgProfile } from "@/lib/org";
import { getProjectOptions } from "@/lib/projects/queries";
import { deleteProperty, setAvailability, updateProperty } from "@/lib/properties/actions";
import { availabilityState, availableFromLabel } from "@/lib/properties/availability";
import { priceUnit, propertyLabel, roomLine } from "@/lib/properties/constants";
import { getProperty } from "@/lib/properties/queries";
import { getSession } from "@/lib/session";
import { agentSiteUrl } from "@/lib/site";

export default async function PropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const [result, org, projects, billing, catalog] = await Promise.all([
    getProperty(session.org.orgId, id),
    getOrgProfile(session.org.orgId),
    getProjectOptions(session.org.orgId),
    session.canSeeAllLeads ? getBilling(session.org.orgId) : null,
    session.canSeeAllLeads ? getCatalog() : null
  ]);
  if (!result) notFound();
  const { property: p, ownerDetails, interestedLeads, matchingLeads } = result;

  const price = `${formatINR(p.price)}${priceUnit(p)}`;
  const siteLink = org?.slug && p.is_public && p.status === "available" ? agentSiteUrl(org.slug) : null;
  const shareText = [
    p.title,
    `${price} · ${[p.locality, p.city].filter(Boolean).join(", ")}`,
    [roomLine(p) || null, p.bedrooms ? `${p.bedrooms} BHK` : null, p.area_sqft ? `${p.area_sqft} sq ft` : null, propertyLabel("furnishing", p.furnishing) !== "—" ? propertyLabel("furnishing", p.furnishing) : null]
      .filter(Boolean)
      .join(" · "),
    p.status === "available" ? availableFromLabel(p.available_from) : null,
    p.latitude != null && p.longitude != null ? `Location: https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}` : null,
    p.media_urls?.[0] ? `Photo: ${p.media_urls[0]}` : null,
    siteLink ? `More: ${siteLink}` : null
  ]
    .filter(Boolean)
    .join("\n");
  const sender = { name: session.fullName || "your broker", orgName: session.org.orgName };

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/properties" className="text-sm font-medium text-[color:var(--brand)]">
          ← Properties
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">{p.title}</h1>
            {p.verified_at ? (
              <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <BadgeCheck className="h-3.5 w-3.5" /> Verified by Brix4
              </p>
            ) : null}
            <p className="text-sm text-[color:var(--muted-foreground)]">
              {price} · {[p.locality, p.city].filter(Boolean).join(", ")} · {propertyLabel("status", p.status)}
            </p>
          </div>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            <MessageCircle className="h-4 w-4 text-emerald-600" />
            Share on WhatsApp
          </a>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <PropertyForm key={`${p.status}${p.is_public}${p.available_from}`} action={updateProperty.bind(null, p.id)} projects={projects} property={p} owner={ownerDetails} submitLabel="Save changes" />

        <aside className="space-y-4">
          {availabilityState(p).choices.length ? (
            <section className="surface-panel space-y-2">
              <h2 className="text-sm font-semibold">{availabilityState(p).label}</h2>
              <AvailabilityButtons id={p.id} listing={p} action={setAvailability} />
            </section>
          ) : null}
          {billing && catalog ? (
            <FeaturePanel
              propertyId={p.id}
              live={p.is_public && p.status === "available"}
              featuredUntil={p.featured_until}
              credits={billing.featured_credits}
              product={catalog.products.find((x) => x.kind === "featured" && x.active)}
              paymentsOn={paymentsConfigured()}
            />
          ) : null}
          <ListingPhotos
            orgId={session.org.orgId}
            propertyId={p.id}
            photos={p.media_urls ?? []}
            latitude={p.latitude}
            longitude={p.longitude}
          />
          <FloorPlan orgId={session.org.orgId} propertyId={p.id} url={p.floor_plan_url} />

          <section className="surface-panel p-0">
            <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">
              Matching buyers <span className="font-normal text-[color:var(--muted-foreground)]">({matchingLeads.length})</span>
            </h2>
            {matchingLeads.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">
                No open lead&apos;s requirement fits this listing yet. Add BHK, budget and localities to your leads to see matches.
              </p>
            ) : (
              <ul className="divide-y divide-[color:var(--border)]">
                {matchingLeads.map((l) => {
                  const wa = whatsappUrl(l.phone, `Hi ${l.full_name.split(" ")[0]}, I have a listing that fits what you're looking for:\n\n${shareText}`);
                  return (
                    <li key={l.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      <Link href={`/dashboard/leads/${l.id}`} className="font-medium hover:text-[color:var(--brand)]">
                        {l.full_name}
                        <span className="ml-1.5 text-xs font-normal text-[color:var(--muted-foreground)]">{labelFor("status", l.status)}</span>
                      </Link>
                      {wa ? (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-secondary px-2.5 py-1 text-xs">
                          Send
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="surface-panel p-0">
            <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">
              Leads interested <span className="font-normal text-[color:var(--muted-foreground)]">({interestedLeads.length})</span>
            </h2>
            {interestedLeads.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">Leads who ask about this listing show up here.</p>
            ) : (
              <ul className="divide-y divide-[color:var(--border)]">
                {interestedLeads.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <Link href={`/dashboard/leads/${l.id}`} className="font-medium hover:text-[color:var(--brand)]">
                      {l.full_name}
                    </Link>
                    <ContactButtons phone={l.phone} name={l.full_name} sender={sender} compact />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {session.canSeeAllLeads ? (
            <form action={deleteProperty.bind(null, p.id)}>
              <button type="submit" className="text-sm text-rose-600 hover:underline dark:text-rose-300">
                Delete this listing
              </button>
            </form>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
