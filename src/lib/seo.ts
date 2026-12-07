import { formatINR } from "./format";

/** Older names people still search for ("flats in Bangalore"). Shown next to the official name in titles and text. */
const CITY_ALIASES: Record<string, string> = {
  bengaluru: "Bangalore",
  gurugram: "Gurgaon",
  mysuru: "Mysore",
  thiruvananthapuram: "Trivandrum",
  kochi: "Cochin",
  vadodara: "Baroda",
  mangaluru: "Mangalore",
  puducherry: "Pondicherry",
  prayagraj: "Allahabad",
  belagavi: "Belgaum"
};

export function cityAlias(city: string): string | null {
  return CITY_ALIASES[city.trim().toLowerCase()] ?? null;
}

/** "Bengaluru (Bangalore)" for known renamed cities, else the name as is. */
export function cityWithAlias(city: string) {
  const alias = cityAlias(city);
  return alias ? `${city} (${alias})` : city;
}

export type PlaceFacts = {
  place: string;
  for_sale: number;
  for_rent: number;
  sale_price_per_sqft: number | null;
  median_rent: number | null;
  localities?: { locality: string; listings: number; sale_price_per_sqft: number | null }[];
};

/** Questions and answers built only from live numbers, shown on city and locality pages. */
export function placeFaqs(f: PlaceFacts): { q: string; a: string }[] {
  const faqs: { q: string; a: string }[] = [];
  const total = f.for_sale + f.for_rent;
  faqs.push({
    q: `How many properties are listed in ${f.place} on Brix4?`,
    a: `${total} ${total === 1 ? "home is" : "homes are"} listed right now: ${f.for_sale} for sale and ${f.for_rent} for rent. Each one is listed by a local agent or the owner, and you can call or WhatsApp them directly.`
  });
  if (f.sale_price_per_sqft)
    faqs.push({
      q: `What is the property rate in ${f.place}?`,
      a: `Homes for sale in ${f.place} are listed at a typical ${formatINR(f.sale_price_per_sqft)} per sq ft on Brix4. This is the middle asking price of current listings, not a valuation.`
    });
  if (f.median_rent)
    faqs.push({
      q: `What is the typical rent in ${f.place}?`,
      a: `The middle asking rent of homes listed in ${f.place} is ${formatINR(f.median_rent)} a month.`
    });
  const ranked = (f.localities ?? []).filter((l) => l.listings > 0).slice(0, 5);
  if (ranked.length > 1)
    faqs.push({
      q: `Which localities in ${f.place} have the most homes listed?`,
      a: `${ranked.map((l) => `${l.locality} (${l.listings})`).join(", ")}.`
    });
  const priced = (f.localities ?? []).filter((l) => l.sale_price_per_sqft).sort((a, b) => a.sale_price_per_sqft! - b.sale_price_per_sqft!);
  if (priced.length > 1)
    faqs.push({
      q: `Which are the more affordable localities in ${f.place}?`,
      a: `Going by asking prices per sq ft on Brix4: ${priced
        .slice(0, 3)
        .map((l) => `${l.locality} (${formatINR(l.sale_price_per_sqft!)}/sq ft)`)
        .join(", ")}.`
    });
  faqs.push({
    q: `Do I pay brokerage to Brix4?`,
    a: `No. Brix4 charges buyers and tenants nothing. Homes marked Owner are listed by the owner directly; for other homes, any brokerage is agreed between you and the agent.`
  });
  return faqs;
}
