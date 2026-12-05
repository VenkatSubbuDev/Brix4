import assert from "node:assert/strict";
import { test } from "node:test";
import { followUpPreset, formatBudget, formatINR, formatPhone, fromIstInputValue, normalizeIndianPhone, startOfIstDay, toIstInputValue } from "@/lib/format";
import { normalizeSource, parseCsv, rowsToLeads } from "./csv";

test("parseCsv handles quotes, escaped quotes, CRLF, BOM and blank lines", () => {
  const rows = parseCsv('﻿Name,Notes\r\n"Reddy, Suresh","Said ""call after 6"""\r\n\r\nKavya,"two\nlines"');
  assert.deepEqual(rows, [["Name", "Notes"], ["Reddy, Suresh", 'Said "call after 6"'], [""], ["Kavya", "two\nlines"]]);
});

test("parseCsv detects tab and semicolon delimiters", () => {
  assert.deepEqual(parseCsv("Name\tPhone\nA\t98450 12345"), [["Name", "Phone"], ["A", "98450 12345"]]);
  assert.deepEqual(parseCsv("Name;Phone\nA;98450 12345"), [["Name", "Phone"], ["A", "98450 12345"]]);
});

test("rowsToLeads maps common portal headers, normalises phones and dedupes within the file", () => {
  const csv = [
    "Customer Name,Mobile No,Email ID,Lead Source,Remarks,Locality,Budget",
    "Suresh Reddy,+91-98450-12345,s@example.com,99 Acres,3 BHK,Whitefield,1.5 Cr",
    "Suresh again,098450 12345,,,,,",
    "Kavya Nair,9900000102,,FB Lead Ad,,HSR,",
    "No Phone,,,,,,",
    "Bad Phone,12345,,,,,",
    ",9900000103,,,,,"
  ].join("\n");
  const result = rowsToLeads(parseCsv(csv), "walk_in");

  assert.equal(result.leads.length, 3);
  assert.equal(result.duplicatesInFile, 1);
  assert.deepEqual(result.unmappedColumns, ["Locality", "Budget"]);
  assert.deepEqual(
    result.errors.map((e) => e.line),
    [5, 6]
  );

  const [suresh, kavya, unnamed] = result.leads;
  assert.equal(suresh.full_name, "Suresh Reddy");
  assert.equal(suresh.phone, "+919845012345");
  assert.equal(suresh.email, "s@example.com");
  assert.equal(suresh.source, "99acres");
  assert.equal(suresh.notes, "3 BHK\nLocality: Whitefield\nBudget: 1.5 Cr");
  assert.equal(kavya.source, "facebook");
  assert.equal(unnamed.full_name, "Name not given");
  assert.equal(unnamed.source, "walk_in");
});

test("rowsToLeads joins First name + Last name", () => {
  const result = rowsToLeads(parseCsv("First Name,Last Name,Phone\nDeepa,Iyer,9900000106"), "other");
  assert.equal(result.leads[0].full_name, "Deepa Iyer");
});

test("rowsToLeads explains a missing phone column", () => {
  const result = rowsToLeads(parseCsv("Name,Email\nA,a@example.com"), "other");
  assert.equal(result.leads.length, 0);
  assert.match(result.errors[0].message, /phone column/i);
});

test("normalizeSource", () => {
  assert.equal(normalizeSource("MagicBricks", "other"), "magicbricks");
  assert.equal(normalizeSource("Housing.com", "other"), "housing");
  assert.equal(normalizeSource("Walk-in", "other"), "walk_in");
  assert.equal(normalizeSource("whatsapp", "other"), "whatsapp");
  assert.equal(normalizeSource("", "referral"), "referral");
  assert.equal(normalizeSource("Newspaper", "referral"), "other");
});

test("phone normalisation matches the database function's cases", () => {
  const cases: [string | null, string | null][] = [
    ["98450 12345", "+919845012345"],
    ["+91-98450-12345", "+919845012345"],
    ["098450 12345", "+919845012345"],
    ["0091 98450 12345", "+919845012345"],
    ["919845012345", "+919845012345"],
    ["080 4123 4567", "+918041234567"],
    ["+1 415 555 0100", "+14155550100"],
    ["", null],
    [null, null]
  ];
  for (const [raw, want] of cases) assert.equal(normalizeIndianPhone(raw), want, String(raw));
  assert.equal(formatPhone("9845012345"), "+91 98450 12345");
});

test("₹ formatting in lakh and crore", () => {
  assert.equal(formatINR(8800000), "₹88 L");
  assert.equal(formatINR(23500000), "₹2.35 Cr");
  assert.equal(formatINR(45000), "₹45K");
  assert.equal(formatINR(null), "—");
  assert.equal(formatBudget(14000000, 17000000), "₹1.4 Cr–1.7 Cr");
  assert.equal(formatBudget(null, 4500000), "up to ₹45 L");
});

test("IST day boundaries and datetime-local round trip", () => {
  // 29 Nov 2026, 01:00 IST = 28 Nov 19:30 UTC: still 29 Nov in India.
  const lateNightUtc = new Date("2026-11-28T19:30:00Z");
  assert.equal(startOfIstDay(lateNightUtc).toISOString(), "2026-11-28T18:30:00.000Z");
  assert.equal(startOfIstDay(lateNightUtc, 1).toISOString(), "2026-11-29T18:30:00.000Z");

  assert.equal(fromIstInputValue("2026-12-01T11:00"), "2026-12-01T05:30:00.000Z");
  assert.equal(toIstInputValue("2026-12-01T05:30:00.000Z"), "2026-12-01T11:00");
  assert.equal(fromIstInputValue("not a date"), null);

  // Follow-up presets land between 10 am and 7 pm IST.
  const at = followUpPreset(1, new Date("2026-11-29T17:00:00Z")); // 10:30 pm IST
  assert.equal(at.toISOString(), "2026-11-30T13:30:00.000Z"); // 7 pm IST next day
});

test("parseIndianAmount reads lakh, crore and thousands", async () => {
  const { parseIndianAmount } = await import("@/lib/format");
  assert.equal(parseIndianAmount("85 L"), 8500000);
  assert.equal(parseIndianAmount("85 lakh"), 8500000);
  assert.equal(parseIndianAmount("1.2 Cr"), 12000000);
  assert.equal(parseIndianAmount("₹45,000"), 45000);
  assert.equal(parseIndianAmount("45k"), 45000);
  assert.equal(parseIndianAmount("Rs. 2.35 crore"), 23500000);
  assert.equal(parseIndianAmount("abc"), null);
  assert.equal(parseIndianAmount("0"), null);
});
