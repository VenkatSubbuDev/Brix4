// Turning map answers into what we show. Pure, so it is tested; the requests are in places.ts.
import { canonicalCity, stateByCode, stateByName } from "@/lib/india-locations";
import { districtForCity, matchDistrict } from "@/lib/india-districts";

export type NearbyPlace = { name: string; distance: string };
export type NearbyGroup = { kind: string; label: string; places: NearbyPlace[] };

/** What we look for near a home. `tags` are OpenStreetMap's; `km` is how far away is still useful. */
export const NEARBY_KINDS = [
  { kind: "metro", label: "Metro and train", tags: ["railway:station"], km: 5 },
  { kind: "bus", label: "Bus stop", tags: ["highway:bus_stop", "amenity:bus_station"], km: 2 },
  { kind: "school", label: "School", tags: ["amenity:school"], km: 4 },
  { kind: "hospital", label: "Hospital", tags: ["amenity:hospital"], km: 4 },
  { kind: "shopping", label: "Shopping", tags: ["shop:mall", "shop:supermarket"], km: 4 },
  { kind: "airport", label: "Airport", tags: ["aeroway:aerodrome"], km: 60 }
] as const;

export function kmBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = Math.PI / 180;
  const x = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

export type Feature = { properties?: { name?: string; osm_value?: string; countrycode?: string }; geometry?: { coordinates?: [number, number] } };

/** The nearest named places of one kind, each name once. */
export function nearest(features: Feature[], lat: number, lng: number, kind: string, maxKm: number, limit = 3): NearbyPlace[] {
  const seen = new Set<string>();
  const out: NearbyPlace[] = [];
  const all = features
    .map((f) => ({ name: f.properties?.name?.trim() ?? "", at: f.geometry?.coordinates }))
    .filter((f): f is { name: string; at: [number, number] } => !!f.name && f.name.length <= 80 && !!f.at)
    // Air bases and flying clubs are "airports" on the map too; people mean one with flights.
    .filter((f) => kind !== "airport" || (/airport/i.test(f.name) && !/air ?force|phase|aeroclub/i.test(f.name)))
    // Small clinics and medicine shops are often marked as hospitals.
    .filter((f) => kind !== "hospital" || !/clinic|^dr\b|dental|skin|hair|physio|veterinary|\bpet\b|pharmac|chemist|medicals?$|medical (store|shop|hall)|wellness (ever|forever)|medplus|1mg/i.test(f.name))
    .map((f) => ({ name: f.name, km: kmBetween(lat, lng, f.at[1], f.at[0]) }))
    .sort((a, b) => a.km - b.km);
  for (const p of all) {
    const key = p.name.toLowerCase();
    if (seen.has(key) || p.km > maxKm || out.length >= limit) continue;
    seen.add(key);
    out.push({ name: p.name, distance: distanceLabel(Math.round(p.km * 10) / 10) });
  }
  return out;
}

/** 0.2 -> "200 m", 1.4 -> "1.4 km". */
export const distanceLabel = (km: number) => (km < 1 ? `${Math.max(100, Math.round(km * 10) * 100)} m` : `${km} km`);

export type FoundAddress = { state: string; district: string | null; city: string | null; locality: string | null };

/** A Nominatim address into our state, district, city and locality; null outside India. */
export function readAddress(a: Record<string, string | undefined> | null | undefined): FoundAddress | null {
  if (!a || a.country_code !== "in") return null;
  const state = stateByCode(a["ISO3166-2-lvl4"]?.replace(/^IN-/, "")) ?? stateByName(a.state);
  if (!state) return null;
  // In a village or a big metro area some of these are missing or are the taluk.
  const cityName = a.city ?? a.town ?? a.municipality ?? a.village ?? a.county;
  const city = cityName ? canonicalCity(cityName.replace(/\b(taluk|tehsil|mandal|municipal corporation)\b/gi, "")) || null : null;
  const district = matchDistrict(state.code, a.state_district) ?? matchDistrict(state.code, a.county) ?? (city ? districtForCity(state.code, city) : null);
  const locality = [a.suburb, a.neighbourhood, a.residential, a.quarter, a.village, a.road].find((v) => v && canonicalCity(v) !== city) ?? null;
  return { state: state.name, district, city, locality: locality?.slice(0, 80) ?? null };
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The locality among the map's answers: the same name (or one inside the other, as in "Electronic City Phase 1") and
 * within 60 km of its city. Null rather than a guess, because buyers trust the distances shown from it.
 */
export function findArea(features: Feature[], locality: string, city: string, centre: { lat: number; lng: number }): { lat: number; lng: number } | null {
  const want = plain(locality);
  const town = plain(city);
  if (want.length < 3) return null;
  const hits = features.flatMap((f) => {
    const at = f.geometry?.coordinates;
    const name = plain(f.properties?.name ?? "");
    if (!at || name.length < 3 || (name === town && want !== town)) return [];
    if (!name.includes(want) && !want.includes(name)) return [];
    const km = kmBetween(centre.lat, centre.lng, at[1], at[0]);
    return km <= 60 ? [{ lat: at[1], lng: at[0], exact: name === want, km }] : [];
  });
  hits.sort((a, b) => Number(b.exact) - Number(a.exact) || a.km - b.km);
  return hits.length ? { lat: hits[0].lat, lng: hits[0].lng } : null;
}
