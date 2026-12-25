// Values must match the CHECK constraints on public.properties (schema v2).
export const PROPERTY_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "available", label: "Available" },
  { value: "token_received", label: "Token received" },
  { value: "under_negotiation", label: "Under negotiation" },
  { value: "sold", label: "Sold" },
  { value: "rented", label: "Rented" },
  { value: "withdrawn", label: "Withdrawn" }
] as const;
export type PropertyStatus = (typeof PROPERTY_STATUSES)[number]["value"];

export const LISTING_PROPERTY_TYPES = [
  { value: "apartment", label: "Apartment" },
  { value: "villa", label: "Villa" },
  { value: "independent_house", label: "Independent house" },
  { value: "plot", label: "Plot" },
  { value: "commercial_office", label: "Office" },
  { value: "commercial_shop", label: "Shop" },
  { value: "warehouse", label: "Warehouse" },
  { value: "agricultural_land", label: "Agricultural land" },
  { value: "pg_hostel", label: "PG / hostel" },
  { value: "shared_room", label: "Room in shared flat" }
] as const;

/** Search choice covering both: portal_search reads it as PGs and shared rooms together. */
export const SHARED_LIVING = "shared_living";
export const SEARCH_PROPERTY_TYPES = [...LISTING_PROPERTY_TYPES, { value: SHARED_LIVING, label: "PG and shared rooms" }] as const;
export const isSharedLiving = (type: string | null | undefined) => type === "pg_hostel" || type === "shared_room" || type === SHARED_LIVING;

export const PG_FOR = [
  { value: "women", label: "Women only" },
  { value: "men", label: "Men only" },
  { value: "any", label: "Anyone" }
] as const;

/** People to a room, as saved in properties.room_sharing. */
export const ROOM_SHARING = [
  { value: 1, label: "Private room" },
  { value: 2, label: "2 sharing" },
  { value: 3, label: "3 sharing" },
  { value: 4, label: "4+ sharing" }
] as const;

type RoomFields = { pg_for?: string | null; room_sharing?: number[] | null; meals_included?: boolean | null };

/** A PG's or shared room's own facts as [label, value] rows; empty for other homes. */
export function roomFacts(l: RoomFields): [string, string][] {
  const rooms = ROOM_SHARING.filter((s) => l.room_sharing?.includes(s.value)).map((s) => s.label);
  return [
    ["For", PG_FOR.find((x) => x.value === l.pg_for)?.label ?? ""],
    ["Rooms", rooms.join(", ")],
    ["Meals", l.meals_included == null ? "" : l.meals_included ? "Included" : "Not included"]
  ].filter((f): f is [string, string] => !!f[1]);
}

/** The same facts in one line for cards: "Women only · 2 sharing · Meals included". */
export const roomLine = (l: RoomFields) =>
  roomFacts(l).filter(([k, v]) => k !== "Meals" || v === "Included").map(([k, v]) => (k === "Meals" ? "Meals included" : v)).join(" · ");

/** PG rent is for one bed. */
export const priceUnit = (l: { listing_kind: string; property_type?: string }) =>
  l.listing_kind === "rent" ? (l.property_type === "pg_hostel" ? "/month per bed" : "/month") : "";

/** "apartments", "PGs and shared rooms": what a search is for, in headings and saved searches. */
export function typePlural(type: string) {
  if (type === SHARED_LIVING) return "PGs and shared rooms";
  if (type === "pg_hostel") return "PGs and hostels";
  if (type === "shared_room") return "Rooms in shared flats";
  return `${(LISTING_PROPERTY_TYPES.find((t) => t.value === type)?.label ?? "property").toLowerCase()}s`;
}

/** " for women with meals", for the same headings. */
export const roomSearchWords = (f: { pgFor?: string | null; sharing?: number | null; meals?: boolean }) =>
  [f.pgFor ? ` for ${f.pgFor}` : "", f.sharing ? `, ${ROOM_SHARING.find((s) => s.value === f.sharing)?.label.toLowerCase()}` : "", f.meals ? ", meals included" : ""].join("");

export const FACINGS = [
  { value: "n", label: "North" },
  { value: "ne", label: "North-east" },
  { value: "e", label: "East" },
  { value: "se", label: "South-east" },
  { value: "s", label: "South" },
  { value: "sw", label: "South-west" },
  { value: "w", label: "West" },
  { value: "nw", label: "North-west" }
] as const;

export const FURNISHING = [
  { value: "unfurnished", label: "Unfurnished" },
  { value: "semi_furnished", label: "Semi-furnished" },
  { value: "fully_furnished", label: "Fully furnished" }
] as const;

// Amenities buyers filter by on brix4.com. Saved as these values in properties.amenities.
export const AMENITIES = [
  { value: "lift", label: "Lift" },
  { value: "power_backup", label: "Power backup" },
  { value: "security", label: "24x7 security" },
  { value: "gated", label: "Gated community" },
  { value: "gym", label: "Gym" },
  { value: "pool", label: "Swimming pool" },
  { value: "clubhouse", label: "Clubhouse" },
  { value: "park", label: "Park / garden" },
  { value: "play_area", label: "Children's play area" },
  { value: "water_24x7", label: "24x7 water" },
  { value: "gas_pipeline", label: "Piped gas" },
  { value: "ev_charging", label: "EV charging" },
  { value: "intercom", label: "Intercom" },
  { value: "cctv", label: "CCTV" },
  { value: "rainwater", label: "Rainwater harvesting" },
  { value: "visitor_parking", label: "Visitor parking" },
  { value: "vastu", label: "Vastu compliant" },
  { value: "wifi", label: "Wi-Fi" },
  { value: "ac", label: "Air conditioning" },
  { value: "modular_kitchen", label: "Modular kitchen" }
] as const;

export const PARKING = [
  { value: "none", label: "No parking" },
  { value: "bike", label: "Bike only" },
  { value: "car", label: "Car" },
  { value: "car_bike", label: "Car and bike" }
] as const;

const maps = {
  status: Object.fromEntries(PROPERTY_STATUSES.map((s) => [s.value, s.label])),
  type: Object.fromEntries(LISTING_PROPERTY_TYPES.map((s) => [s.value, s.label])),
  facing: Object.fromEntries(FACINGS.map((s) => [s.value, s.label])),
  furnishing: Object.fromEntries(FURNISHING.map((s) => [s.value, s.label])),
  amenity: Object.fromEntries(AMENITIES.map((s) => [s.value, s.label])),
  parking: Object.fromEntries(PARKING.map((s) => [s.value, s.label]))
};

export function propertyLabel(kind: keyof typeof maps, value: string | null | undefined) {
  if (!value) return "—";
  return maps[kind][value] ?? value;
}

export const isPropertyStatus = (v: unknown): v is PropertyStatus => PROPERTY_STATUSES.some((s) => s.value === v);
