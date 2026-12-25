import assert from "node:assert/strict";
import { test } from "node:test";
import { findArea, distanceLabel, nearest, readAddress, type Feature } from "./place-format";

const at = (name: string | undefined, lat: number, lng: number): Feature => ({ properties: { name }, geometry: { coordinates: [lng, lat] } });

test("nearest places: in order, once each, named, and not too far", () => {
  const got = nearest([at("Far", 13.5, 77.7), at("B", 13.0, 77.7), at("A", 12.99, 77.7), at("a", 12.991, 77.7), at(undefined, 12.99, 77.7)], 12.98, 77.7, "metro", 5);
  assert.deepEqual(got, [{ name: "A", distance: "1.1 km" }, { name: "B", distance: "2.2 km" }]);
});

test("air bases aren't airports", () => {
  const got = nearest([at("Yelahanka Air Force Station", 13.13, 77.6), at("Jakkur Aerodrome", 13.07, 77.6), at("Kempegowda International Airport", 13.2, 77.7)], 12.98, 77.7, "airport", 60);
  assert.deepEqual(got.map((p) => p.name), ["Kempegowda International Airport"]);
});

test("clinics and medicine shops marked as hospitals are left out", () => {
  const got = nearest([at("Reborn Skin and Hair Clinic", 12.98, 77.7), at("Dr. S Deo", 12.98, 77.7), at("Wellness Ever", 12.98, 77.7), at("Apollo Pharmacy", 12.98, 77.7), at("Sri Sai Medicals", 12.98, 77.7), at("Manipal Medical College Hospital", 12.985, 77.7), at("Jupiter Hospital", 12.99, 77.7)], 12.98, 77.7, "hospital", 4);
  assert.deepEqual(got.map((p) => p.name), ["Manipal Medical College Hospital", "Jupiter Hospital"]);
});

test("distances read naturally", () => {
  assert.deepEqual([distanceLabel(0), distanceLabel(0.2), distanceLabel(1.4)], ["100 m", "200 m", "1.4 km"]);
});

test("a map address becomes our state, district, city and locality", () => {
  assert.deepEqual(
    readAddress({ country_code: "in", "ISO3166-2-lvl4": "IN-KA", state: "Karnataka", state_district: "Bengaluru Urban", city: "Bangalore", suburb: "Whitefield", road: "ITPL Road" }),
    { state: "Karnataka", district: "Bengaluru Urban", city: "Bengaluru", locality: "Whitefield" }
  );
  // A village: no city, no suburb.
  assert.deepEqual(
    readAddress({ country_code: "in", "ISO3166-2-lvl4": "IN-TS", state: "Telangana", state_district: "Medak District", village: "Toopran" }),
    { state: "Telangana", district: "Medak", city: "Toopran", locality: null }
  );
  assert.equal(readAddress({ country_code: "np", state: "Bagmati" }), null);
  assert.equal(readAddress(undefined), null);
});

test("an area is only used when it is the right one, never the middle of the city", () => {
  const hyd = { lat: 17.385, lng: 78.487 };
  const find = (rows: ReturnType<typeof at>[], area: string) => findArea(rows, area, "Hyderabad", hyd);
  assert.deepEqual(find([at("Hyderabad", 17.385, 78.487), at("Kokapet", 17.395, 78.337)], "Kokapet"), { lat: 17.395, lng: 78.337 });
  assert.equal(find([at("Hyderabad", 17.385, 78.487)], "Kokapet"), null);
  assert.equal(find([at("Kokapet", 12.97, 77.59)], "Kokapet"), null); // same name, another city
  assert.deepEqual(find([at("Gachibowli", 17.44, 78.349)], "Gachibowli Phase 2"), { lat: 17.44, lng: 78.349 });
  assert.deepEqual(find([at("Old Kokapet", 17.39, 78.4), at("Kokapet", 17.395, 78.337)], "kokapet"), { lat: 17.395, lng: 78.337 });
});
