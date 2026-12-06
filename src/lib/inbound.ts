// Reads a lead out of whatever a portal, ad platform or automation tool posts to /api/inbound/<key>:
// JSON (any common field names, nested objects, Facebook-style field_data), form posts, or the plain text
// of a lead email from 99acres / MagicBricks / Housing.com forwarded by an email-to-webhook service.

export type InboundLead = { name: string; phone: string; email: string | null; message: string | null; source: string };

export const INBOUND_SOURCES = ["99acres", "magicbricks", "housing", "nobroker", "facebook", "instagram", "google", "website", "whatsapp", "other"] as const;

const FIELDS = {
  name: ["name", "fullname", "contactname", "contactperson", "sendername", "customername", "leadname", "buyername", "clientname", "username"],
  firstName: ["firstname", "fname"],
  lastName: ["lastname", "lname", "surname"],
  phone: [
    "phone", "mobile", "phonenumber", "mobilenumber", "mobileno", "phoneno", "contactnumber", "contactno", "contact",
    "sendermobile", "senderphone", "whatsapp", "whatsappnumber", "cellphone", "tel", "telephone", "customerphone", "customermobile"
  ],
  email: ["email", "emailid", "emailaddress", "senderemail", "customeremail", "mail"],
  message: ["message", "query", "requirement", "requirements", "comments", "comment", "notes", "note", "enquiry", "inquiry", "remarks", "description", "msg"],
  extra: ["project", "projectname", "property", "propertyname", "propertytitle", "listing", "locality", "location", "city", "budget", "bhk", "propertytype", "subject", "adname", "formname", "campaignname"],
  source: ["source", "leadsource", "portal", "platform", "utmsource"],
  text: ["text", "plain", "bodyplain", "body", "textbody", "strippedtext", "content", "emailbody"]
};

const keyOf = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Flattens nested JSON into lowercase-key -> text, the first value winning. */
function flatten(value: unknown, out: Map<string, string>, depth = 0) {
  if (depth > 4 || value == null) return;
  if (Array.isArray(value)) {
    for (const item of value) {
      // Facebook lead ads / Zapier: [{ name: "phone_number", values: ["+91..."] }]
      if (item && typeof item === "object" && "name" in item && ("values" in item || "value" in item)) {
        const v = (item as { values?: unknown; value?: unknown }).values ?? (item as { value?: unknown }).value;
        const text = Array.isArray(v) ? v.join(", ") : v;
        const k = keyOf(String((item as { name: unknown }).name));
        if (typeof text === "string" || typeof text === "number") {
          if (!out.has(k)) out.set(k, String(text).trim());
        }
      } else {
        flatten(item, out, depth + 1);
      }
    }
    return;
  }
  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v && typeof v === "object") flatten(v, out, depth + 1);
      else if (typeof v === "string" || typeof v === "number") {
        const key = keyOf(k);
        if (!out.has(key) && String(v).trim()) out.set(key, String(v).trim());
      }
    }
  }
}

const pick = (m: Map<string, string>, keys: string[]) => {
  for (const k of keys) {
    const v = m.get(k);
    if (v) return v;
  }
  return null;
};

/** An Indian mobile or landline in free text: "+91-98450 12345", "098450 12345", "9845012345". */
export function findPhone(text: string): string | null {
  for (const m of text.matchAll(/(?:\+|\b)[\d(][\d \t().-]{8,18}\d\b/g)) {
    const raw = m[0].trim();
    const d = raw.replace(/\D/g, "");
    const ok =
      (d.length === 10 && /^[6-9]/.test(d)) ||
      (d.length === 11 && d.startsWith("0")) ||
      (d.length === 12 && d.startsWith("91")) ||
      (d.length === 14 && d.startsWith("0091"));
    if (ok) return raw;
  }
  return null;
}

const findEmail = (text: string) => text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? null;

/** Which portal a lead came from, from a hint or from the words in it. */
export function detectSource(hint: string | null | undefined, text: string): string {
  const h = keyOf(hint ?? "");
  const known = INBOUND_SOURCES.find((s) => keyOf(s) === h);
  if (known) return known;
  if (/housing\.?com/.test(h)) return "housing";
  if (h === "fb" || h === "meta") return "facebook";
  const t = text.toLowerCase();
  if (t.includes("99acres")) return "99acres";
  if (t.includes("magicbricks")) return "magicbricks";
  if (t.includes("housing.com")) return "housing";
  if (t.includes("nobroker")) return "nobroker";
  if (t.includes("facebook") || t.includes("leadgen")) return "facebook";
  if (t.includes("instagram")) return "instagram";
  return h ? "other" : "other";
}

/** "Name: Ravi Kumar" / "Mobile - 98450 12345" lines of a lead email, as a map. */
function labelledLines(text: string) {
  const m = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const hit = line.match(/^\s*\*?\s*([A-Za-z][A-Za-z ./()]{1,30}?)\s*\*?\s*[:\-–]\s*(.+?)\s*$/);
    if (hit) {
      const k = keyOf(hit[1]);
      if (!m.has(k)) m.set(k, hit[2].replace(/\*+/g, "").trim());
    }
  }
  return m;
}

function fromText(text: string, sourceHint: string | null | undefined): InboundLead | null {
  const lines = labelledLines(text);
  const phoneField = pick(lines, FIELDS.phone);
  const phone = (phoneField && findPhone(phoneField)) || findPhone(text);
  if (!phone) return null;
  const name = pick(lines, FIELDS.name) ?? text.match(/\b(?:Dear|Hi)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/)?.[1] ?? "";
  const extra = FIELDS.extra.map((k) => lines.get(k) && `${k}: ${lines.get(k)}`).filter(Boolean);
  const message = [pick(lines, FIELDS.message), ...extra].filter(Boolean).join("\n") || null;
  return {
    name: name.slice(0, 120),
    phone,
    email: pick(lines, FIELDS.email) ?? findEmail(text),
    message: message?.slice(0, 2000) ?? null,
    source: detectSource(sourceHint, text)
  };
}

/** The lead in a posted body, or null when there's no phone number in it. */
export function parseInbound(body: string, contentType: string, sourceHint?: string | null): InboundLead | null {
  const type = contentType.toLowerCase();
  const trimmed = body.trim();
  if (!trimmed) return null;

  let fields: Map<string, string> | null = null;
  if (type.includes("json") || /^[{[]/.test(trimmed)) {
    try {
      fields = new Map();
      flatten(JSON.parse(trimmed), fields);
    } catch {
      fields = null;
    }
  } else if (type.includes("x-www-form-urlencoded")) {
    fields = new Map();
    flatten(Object.fromEntries(new URLSearchParams(trimmed)), fields);
  }
  if (!fields) return fromText(trimmed, sourceHint);

  const hint = sourceHint || pick(fields, FIELDS.source);
  const phoneField = pick(fields, FIELDS.phone);
  const phone = phoneField ? (findPhone(phoneField) ?? (phoneField.replace(/\D/g, "").length >= 10 ? phoneField : null)) : null;
  if (!phone) {
    // An email-forwarding service that posts the email itself: { subject, text: "..." }
    const text = pick(fields, FIELDS.text);
    return text ? fromText(`${fields.get("subject") ?? ""}\n${fields.get("from") ?? ""}\n${text}`, hint) : null;
  }
  const first = pick(fields, FIELDS.firstName);
  const last = pick(fields, FIELDS.lastName);
  const name = pick(fields, FIELDS.name) ?? [first, last].filter(Boolean).join(" ");
  const extra = FIELDS.extra.map((k) => fields.get(k) && `${k}: ${fields.get(k)}`).filter(Boolean);
  const message = [pick(fields, FIELDS.message), ...extra].filter(Boolean).join("\n") || null;
  return {
    name: name.slice(0, 120),
    phone,
    email: pick(fields, FIELDS.email),
    message: message?.slice(0, 2000) ?? null,
    source: detectSource(hint, [...fields.values()].join(" "))
  };
}
