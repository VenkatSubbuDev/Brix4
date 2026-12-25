import { NEARBY_KINDS, findArea, nearest, readAddress, type Feature, type FoundAddress, type NearbyGroup } from "@/lib/place-format";

// Nearby places and addresses, from OpenStreetMap's free public services: Photon (komoot) for places, Nominatim for
// addresses. Both ask for few requests and a name, so answers are kept for 30 days and coordinates are rounded (which
// also shares the answers between neighbours). Failed answers aren't kept: Next caches only 200s.
// shortcut: free shared servers, no promise of uptime. When traffic grows, set PLACES_URL / GEOCODE_URL to a paid or
// own server of the same software.

const PLACES_URL = process.env.PLACES_URL || "https://photon.komoot.io";
const GEOCODE_URL = process.env.GEOCODE_URL || "https://nominatim.openstreetmap.org";

async function getJson<T>(url: string, retries = 2): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": process.env.MAP_USER_AGENT || "property-portal/1.0", "Accept-Language": "en" },
      next: { revalidate: 30 * 86400 },
      signal: AbortSignal.timeout(8000)
    });
    if (res.ok) return (await res.json()) as T;
    // Photon turns requests away for a moment when several come at once.
    if (retries && (res.status === 503 || res.status === 429)) {
      await new Promise((r) => setTimeout(r, 600 + Math.random() * 900));
      return getJson<T>(url, retries - 1);
    }
    console.error("Map service answered", res.status, new URL(url).host);
  } catch (e) {
    const slow = (e as Error).name === "TimeoutError"; // waited long enough already
    if (retries && !slow) return getJson<T>(url, retries - 1);
    console.error("Map service failed", new URL(url).host, (e as Error).name);
  }
  return null;
}

/** Rough borders, so the routes can't be used to look up the rest of the world. */
export const inIndia = (lat: number, lng: number) => lat >= 6 && lat <= 37.6 && lng >= 68 && lng <= 97.5;

async function searchPlaces(params: Record<string, string>) {
  const q = new URLSearchParams({ lang: "en", ...params });
  q.append("osm_tag", "place");
  const found = await getJson<{ features?: Feature[] }>(`${PLACES_URL}/api?${q}`);
  return (found?.features ?? []).filter((f) => f.properties?.countrycode === "IN");
}

/**
 * The middle of a locality, for listings without a pin. The city is found first and the locality near it: asked for
 * both at once, the map answers with the middle of the city when it doesn't know the pair.
 */
async function centreOf(locality: string, city: string) {
  const at = (await searchPlaces({ q: `${city}, India`, limit: "3" }))[0]?.geometry?.coordinates;
  if (!at) return null;
  const near = await searchPlaces({ q: locality, limit: "10", lat: at[1].toFixed(2), lon: at[0].toFixed(2) });
  return findArea(near, locality, city, { lat: at[1], lng: at[0] });
}

/**
 * Metro, bus, schools, hospitals, shops and the airport near a home. `centre` is true when the distances are from the
 * middle of the area, because the listing has no pin.
 */
export async function nearbyPlaces(home: { latitude: number | null; longitude: number | null; locality: string | null; city: string }): Promise<{ groups: NearbyGroup[]; centre: boolean }> {
  const pinned = home.latitude != null && home.longitude != null;
  // Without a pin and a locality, the middle of a whole city says nothing.
  const at = pinned ? { lat: home.latitude!, lng: home.longitude! } : home.locality ? await centreOf(home.locality, home.city) : null;
  if (!at || !inIndia(at.lat, at.lng)) return { groups: [], centre: false };
  const lat = Number(at.lat.toFixed(3)); // about 100 m
  const lng = Number(at.lng.toFixed(3));

  const groups: NearbyGroup[] = [];
  // Two at a time: Photon turns away more from one address.
  for (let i = 0; i < NEARBY_KINDS.length; i += 2) {
    const pair = await Promise.all(
      NEARBY_KINDS.slice(i, i + 2).map(async (k) => {
        const q = new URLSearchParams({ lat: String(lat), lon: String(lng), radius: String(k.km), limit: k.kind === "airport" ? "15" : "8", lang: "en" });
        for (const t of k.tags) q.append("osm_tag", t);
        const found = await getJson<{ features?: Feature[] }>(`${PLACES_URL}/reverse?${q}`);
        return { kind: k.kind, label: k.label, places: nearest(found?.features ?? [], lat, lng, k.kind, k.km, k.kind === "airport" ? 1 : 3) };
      })
    );
    groups.push(...pair.filter((g) => g.places.length));
  }
  return { groups, centre: !pinned };
}

/** The address at a point, for "Use my current location". */
export async function addressAt(lat: number, lng: number): Promise<FoundAddress | null> {
  if (!inIndia(lat, lng)) return null;
  const q = new URLSearchParams({ format: "jsonv2", addressdetails: "1", zoom: "17", lat: lat.toFixed(4), lon: lng.toFixed(4) });
  const found = await getJson<{ address?: Record<string, string> }>(`${GEOCODE_URL}/reverse?${q}`);
  return readAddress(found?.address);
}
