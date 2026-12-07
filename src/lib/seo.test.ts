import assert from "node:assert/strict";
import { test } from "node:test";
import { cityWithAlias, placeFaqs } from "./seo";

test("renamed cities carry the name people still search for", () => {
  assert.equal(cityWithAlias("Bengaluru"), "Bengaluru (Bangalore)");
  assert.equal(cityWithAlias("gurugram"), "gurugram (Gurgaon)");
  assert.equal(cityWithAlias("Hyderabad"), "Hyderabad");
});

test("FAQs only state numbers that exist", () => {
  const bare = placeFaqs({ place: "Whitefield, Bengaluru", for_sale: 1, for_rent: 0, sale_price_per_sqft: null, median_rent: null });
  assert.equal(bare.length, 2);
  assert.match(bare[0].a, /1 home is listed right now: 1 for sale and 0 for rent/);
  assert.ok(!bare.some((f) => /rate|rent in/.test(f.q)));

  const full = placeFaqs({
    place: "Bengaluru",
    for_sale: 10,
    for_rent: 5,
    sale_price_per_sqft: 8500,
    median_rent: 30000,
    localities: [
      { locality: "Whitefield", listings: 8, sale_price_per_sqft: 9000 },
      { locality: "Hebbal", listings: 7, sale_price_per_sqft: 7000 }
    ]
  });
  assert.equal(full.length, 6);
  assert.match(full.find((f) => /affordable/.test(f.q))!.a, /^Going by .*Hebbal.*Whitefield/);
});
