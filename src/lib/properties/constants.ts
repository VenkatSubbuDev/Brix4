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
  { value: "pg_hostel", label: "PG / hostel" }
] as const;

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
