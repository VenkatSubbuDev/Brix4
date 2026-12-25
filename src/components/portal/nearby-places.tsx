import { Bus, GraduationCap, Hospital, Plane, ShoppingBag, TrainFront } from "lucide-react";
import { nearbyPlaces } from "@/lib/places";

const ICONS: Record<string, typeof Bus> = { metro: TrainFront, bus: Bus, school: GraduationCap, hospital: Hospital, shopping: ShoppingBag, airport: Plane };

/** Metro, schools, hospitals and more near a home, found from its location. Shows nothing when the map has no answer. */
export async function NearbyPlaces({ listing }: { listing: { latitude: number | null; longitude: number | null; locality: string | null; city: string } }) {
  const { groups, centre } = await nearbyPlaces(listing);
  if (!groups.length) return null;
  return (
    <section>
      <h2 className="font-semibold">What&apos;s nearby</h2>
      <p className="text-xs text-[color:var(--muted-foreground)]">
        Straight-line distance{centre ? ` from the middle of ${listing.locality}. The owner hasn't pinned the exact place yet` : ""}.
      </p>
      <ul className="mt-2 grid gap-3 sm:grid-cols-2">
        {groups.map((g) => {
          const Icon = ICONS[g.kind];
          return (
            <li key={g.kind} className="rounded-xl border border-[color:var(--border)] p-3 text-sm">
              <h3 className="flex items-center gap-1.5 font-medium">
                <Icon className="h-4 w-4 text-[color:var(--brand)]" /> {g.label}
              </h3>
              <ul className="mt-1.5 space-y-1">
                {g.places.map((p) => (
                  <li key={p.name} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{p.name}</span>
                    <span className="shrink-0 text-[color:var(--muted-foreground)]">{p.distance}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-[color:var(--muted-foreground)]">
        Places from{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">
          © OpenStreetMap contributors
        </a>
        . Check anything that matters to you when you visit.
      </p>
    </section>
  );
}
