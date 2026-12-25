import { parseIndianAmount } from "@/lib/format";
import { canonicalCity, stateByName, stateForCity } from "@/lib/india-locations";
import { districtsOf } from "@/lib/india-districts";
import { AMENITIES, FACINGS, FURNISHING, LISTING_PROPERTY_TYPES, PARKING, PG_FOR, ROOM_SHARING, isPropertyStatus, isSharedLiving } from "./constants";

// Listing form parsing, shared by the agent app and owners' listings on brix4.com.

/** The database's listing-limit message, without its code. */
export function listingError(message: string, where = "See Plan & billing in the menu.") {
  return message.startsWith("PLAN_LIMIT: ") ? `${message.slice(12)} ${where}` : message;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const optional = (fd: FormData, key: string) => str(fd, key) || null;
const int = (fd: FormData, key: string) => {
  const n = Number.parseInt(str(fd, key), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const coordinate = (fd: FormData, key: string, max: number) => {
  const n = Number(str(fd, key));
  return str(fd, key) && Number.isFinite(n) && Math.abs(n) <= max ? n : null;
};
const oneOf = <T extends readonly { value: string }[]>(list: T, v: string) => (list.some((x) => x.value === v) ? v : null);

export function fieldsFromForm(fd: FormData) {
  const title = str(fd, "title");
  const city = canonicalCity(str(fd, "city"));
  const state = stateByName(str(fd, "state"))?.name ?? stateForCity(city)?.name ?? null;
  const district = districtsOf(stateByName(state)?.code).find((d) => d === str(fd, "district")) ?? null;
  // Only sent when it was just set in the form; a pin from the app stays as it is.
  const latitude = coordinate(fd, "latitude", 90);
  const longitude = coordinate(fd, "longitude", 180);
  const price = parseIndianAmount(str(fd, "price"));
  const type = oneOf(LISTING_PROPERTY_TYPES, str(fd, "property_type"));
  const status = str(fd, "status");
  if (!title) return { error: "Give the listing a title, like “3 BHK in Prestige Lakeside”." };
  if (!type) return { error: "Pick the property type." };
  if (!city) return { error: "Enter the city." };
  if (!price) return { error: "Enter the price, like 85 L, 1.2 Cr or 45000." };
  const commission = Number.parseFloat(str(fd, "commission_pct"));
  const possession = str(fd, "possession");
  const market = str(fd, "market");
  const video = str(fd, "video_url");
  if (video && !/^https:\/\/\S+$/.test(video)) return { error: "The video link must start with https:// (YouTube or Google Drive)." };
  const pets = str(fd, "pets_allowed");
  const available = str(fd, "available_from");
  // Cleared when the type changes to something else.
  const shared = isSharedLiving(type);
  const sharing = ROOM_SHARING.map((s) => s.value).filter((n) => fd.getAll("room_sharing").includes(String(n)));
  const meals = str(fd, "meals_included");

  return {
    fields: {
      title,
      property_type: type,
      listing_kind: str(fd, "listing_kind") === "rent" ? "rent" : "sale",
      market: market === "resale" || market === "new_project" ? market : null,
      city,
      state,
      district,
      ...(latitude != null && longitude != null ? { latitude, longitude } : {}),
      locality: optional(fd, "locality"),
      price,
      status: isPropertyStatus(status) ? status : "available",
      bedrooms: int(fd, "bedrooms"),
      bathrooms: int(fd, "bathrooms"),
      area_sqft: int(fd, "area_sqft"),
      description: optional(fd, "description"),
      project_name: optional(fd, "project_name"),
      // Only sent when the agency has projects; leave the link alone otherwise.
      ...(fd.has("project_id") ? { project_id: UUID.test(str(fd, "project_id")) ? str(fd, "project_id") : null } : {}),
      tower: optional(fd, "tower"),
      floor_number: int(fd, "floor_number"),
      unit_number: optional(fd, "unit_number"),
      facing: oneOf(FACINGS, str(fd, "facing")),
      furnishing: oneOf(FURNISHING, str(fd, "furnishing")),
      possession: possession === "ready" || possession === "under_construction" ? possession : null,
      rera_number: optional(fd, "rera_number"),
      amenities: fd.getAll("amenities").filter((a): a is string => typeof a === "string" && AMENITIES.some((x) => x.value === a)),
      video_url: video ? video.slice(0, 500) : null,
      maintenance_monthly: parseIndianAmount(str(fd, "maintenance_monthly")),
      deposit: parseIndianAmount(str(fd, "deposit")),
      available_from: /^\d{4}-\d{2}-\d{2}$/.test(available) ? available : null,
      parking: oneOf(PARKING, str(fd, "parking")),
      pets_allowed: pets === "yes" ? true : pets === "no" ? false : null,
      pg_for: shared ? oneOf(PG_FOR, str(fd, "pg_for")) : null,
      room_sharing: shared && sharing.length ? sharing : null,
      meals_included: shared && meals ? meals === "yes" : null,
      is_public: fd.get("is_public") === "on"
    },
    owner: {
      owner_name: optional(fd, "owner_name"),
      owner_phone: optional(fd, "owner_phone"),
      owner_notes: optional(fd, "owner_notes"),
      commission_pct: Number.isFinite(commission) && commission >= 0 && commission <= 100 ? commission : null
    }
  };
}

