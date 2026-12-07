import Link from "next/link";
import { headers } from "next/headers";
import { PropertyForm } from "@/components/properties/property-form";
import { locationFromHeaders } from "@/lib/activity";
import { canonicalCity, stateByCode, stateForCity } from "@/lib/india-locations";
import { getOrgProfile } from "@/lib/org";
import { getProjectOptions } from "@/lib/projects/queries";
import { createProperty } from "@/lib/properties/actions";
import { getSession } from "@/lib/session";

export default async function NewPropertyPage() {
  const session = await getSession();
  const [org, projects] = await Promise.all([getOrgProfile(session.org.orgId), getProjectOptions(session.org.orgId)]);
  // Default location: the agency's city, else where the broker's network is (approximate, from Vercel).
  const here = locationFromHeaders(await headers());
  const detectedCity = here.country === "IN" && here.city ? canonicalCity(here.city) : undefined;
  const city = org?.city ?? detectedCity;
  const state = org?.state ?? (city ? stateForCity(city)?.name : undefined) ?? (here.country === "IN" ? stateByCode(here.region)?.name : undefined);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/properties" className="text-sm font-medium text-[color:var(--brand)]">
        ← Properties
      </Link>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Add property</h1>
      <PropertyForm action={createProperty} projects={projects} submitLabel="Save listing" defaultCity={city ?? undefined} defaultState={state ?? undefined} />
    </div>
  );
}
