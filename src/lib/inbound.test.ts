import assert from "node:assert/strict";
import { test } from "node:test";
import { detectSource, findPhone, parseInbound } from "./inbound";

test("JSON with common field names", () => {
  const lead = parseInbound(
    JSON.stringify({ full_name: "Suresh Reddy", mobile: "+91 98450 12345", email: "s@example.com", requirement: "3 BHK", locality: "Whitefield" }),
    "application/json",
    "99acres"
  );
  assert.deepEqual(lead, {
    name: "Suresh Reddy",
    phone: "+91 98450 12345",
    email: "s@example.com",
    message: "3 BHK\nlocality: Whitefield",
    source: "99acres"
  });
});

test("Facebook lead ads field_data, nested", () => {
  const lead = parseInbound(
    JSON.stringify({
      lead: {
        field_data: [
          { name: "full_name", values: ["Kavya Nair"] },
          { name: "phone_number", values: ["+919900000102"] },
          { name: "email", values: ["k@example.com"] }
        ]
      },
      platform: "fb"
    }),
    "application/json"
  );
  assert.equal(lead?.name, "Kavya Nair");
  assert.equal(lead?.phone, "+919900000102");
  assert.equal(lead?.source, "facebook");
});

test("first and last name, form post", () => {
  const lead = parseInbound("first_name=Arjun&last_name=Mehta&phone=9900000103&source=magicbricks", "application/x-www-form-urlencoded");
  assert.equal(lead?.name, "Arjun Mehta");
  assert.equal(lead?.source, "magicbricks");
});

test("plain text of a portal lead email", () => {
  const email = `You have received a new response on 99acres.com
Name: Lakshmi Prasad
Mobile: +91-99000-00104
Email: lakshmi@example.com
Property: 3 BHK Apartment in Varthur, Bengaluru
Message: Is it still available?`;
  const lead = parseInbound(email, "text/plain");
  assert.equal(lead?.name, "Lakshmi Prasad");
  assert.equal(lead?.phone, "+91-99000-00104");
  assert.equal(lead?.email, "lakshmi@example.com");
  assert.equal(lead?.source, "99acres");
  assert.match(lead?.message ?? "", /still available[\s\S]*property: 3 BHK/);
});

test("email-forwarding service posting the email as JSON", () => {
  const lead = parseInbound(
    JSON.stringify({ subject: "New lead from MagicBricks", from: "alerts@magicbricks.com", text: "Contact Person: Ravi\nContact No. - 098450 11111" }),
    "application/json"
  );
  assert.equal(lead?.name, "Ravi");
  assert.equal(lead?.phone, "098450 11111");
  assert.equal(lead?.source, "magicbricks");
});

test("no phone number means no lead", () => {
  assert.equal(parseInbound(JSON.stringify({ name: "X" }), "application/json"), null);
  assert.equal(parseInbound("hello", "text/plain"), null);
  assert.equal(parseInbound("", "application/json"), null);
});

test("findPhone and detectSource", () => {
  assert.equal(findPhone("call me on 98450 12345 today"), "98450 12345");
  assert.equal(findPhone("+91 80 4123 4567"), "+91 80 4123 4567");
  assert.equal(findPhone("order 12345"), null);
  assert.equal(detectSource("Housing.com", ""), "housing");
  assert.equal(detectSource(null, "via NoBroker"), "nobroker");
  assert.equal(detectSource("tiktok", ""), "other");
});
