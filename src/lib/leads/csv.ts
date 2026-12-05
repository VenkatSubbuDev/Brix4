// CSV import for leads. Pure functions, no I/O, so they run in tests and on the server.
import { normalizeIndianPhone } from "@/lib/format";
import { isLeadSource, type LeadSource } from "./constants";

export const MAX_IMPORT_ROWS = 2000;

export type ImportLead = {
  line: number; // 1-based line in the file, for error messages
  full_name: string;
  phone: string | null;
  email: string | null;
  source: LeadSource;
  notes: string | null;
};

export type ImportParseResult = {
  leads: ImportLead[];
  errors: { line: number; message: string }[];
  duplicatesInFile: number;
  unmappedColumns: string[];
};

/** RFC 4180-style CSV parser: quoted fields, "" escapes, CRLF/LF, BOM. Detects comma, tab or semicolon. */
export function parseCsv(text: string): string[][] {
  const input = text.replace(/^﻿/, "");
  const firstLine = input.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [",", "\t", ";"].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best
  );

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// Column names seen in portal exports, Facebook lead forms and hand-made sheets.
const HEADER_ALIASES: Record<"full_name" | "phone" | "email" | "source" | "notes", string[]> = {
  full_name: ["name", "full name", "fullname", "customer name", "client name", "lead name", "buyer name", "contact name"],
  phone: ["phone", "mobile", "mobile number", "mobile no", "phone number", "phone no", "contact", "contact number", "contact no", "whatsapp", "whatsapp number", "number", "cell"],
  email: ["email", "email id", "email address", "e-mail", "mail"],
  source: ["source", "lead source", "portal", "channel", "platform"],
  notes: ["notes", "note", "remarks", "remark", "comments", "comment", "message", "requirement", "requirements"]
};

const SOURCE_ALIASES: [RegExp, LeadSource][] = [
  [/99\s*acres/, "99acres"],
  [/magic\s*bricks|^mb$/, "magicbricks"],
  [/housing/, "housing"],
  [/no\s*broker/, "nobroker"],
  [/facebook|^fb\b|meta/, "facebook"],
  [/instagram|^insta/, "instagram"],
  [/google|adwords/, "google"],
  [/website|web\b|landing/, "website"],
  [/walk[\s-]*in/, "walk_in"],
  [/referr?al|reference/, "referral"],
  [/whats\s*app|^wa$/, "whatsapp"]
];

export function normalizeSource(raw: string | null | undefined, fallback: LeadSource): LeadSource {
  const s = (raw ?? "").trim().toLowerCase();
  if (!s) return fallback;
  if (isLeadSource(s)) return s;
  for (const [pattern, source] of SOURCE_ALIASES) {
    if (pattern.test(s)) return source;
  }
  return "other";
}

const clean = (h: string) => h.trim().toLowerCase().replace(/[_.:]+/g, " ").replace(/\s+/g, " ");

/** Map parsed CSV rows to leads. Rows without a usable phone or name are reported, not imported. */
export function rowsToLeads(rows: string[][], defaultSource: LeadSource): ImportParseResult {
  const errors: ImportParseResult["errors"] = [];
  const nonEmpty = rows.map((cells, i) => ({ cells, line: i + 1 })).filter((r) => r.cells.some((c) => c.trim() !== ""));
  if (nonEmpty.length === 0) {
    return { leads: [], errors: [{ line: 1, message: "The file is empty." }], duplicatesInFile: 0, unmappedColumns: [] };
  }

  const header = nonEmpty[0].cells.map(clean);
  const index: Partial<Record<keyof typeof HEADER_ALIASES, number>> = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [keyof typeof HEADER_ALIASES, string[]][]) {
    const i = header.findIndex((h) => aliases.includes(h));
    if (i >= 0) index[field] = i;
  }
  // "First name" + "Last name" columns
  const first = header.findIndex((h) => h === "first name");
  const last = header.findIndex((h) => h === "last name");

  if (index.phone === undefined) {
    return {
      leads: [],
      errors: [{ line: nonEmpty[0].line, message: "Couldn't find a phone column. Name it Phone or Mobile." }],
      duplicatesInFile: 0,
      unmappedColumns: []
    };
  }

  const used = new Set([...Object.values(index), first, last].filter((i) => i >= 0));
  const extraColumns = nonEmpty[0].cells.map((h, i) => ({ h: h.trim(), i })).filter(({ h, i }) => h && !used.has(i));

  const dataRows = nonEmpty.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    errors.push({ line: dataRows[MAX_IMPORT_ROWS].line, message: `Only the first ${MAX_IMPORT_ROWS} rows are imported at a time.` });
  }

  const seen = new Set<string>();
  let duplicatesInFile = 0;
  const leads: ImportLead[] = [];

  for (const { cells, line } of dataRows.slice(0, MAX_IMPORT_ROWS)) {
    const get = (i: number | undefined) => (i === undefined || i < 0 ? "" : (cells[i] ?? "").trim());

    const rawPhone = get(index.phone);
    const phone = normalizeIndianPhone(rawPhone);
    if (!phone || phone.replace(/\D/g, "").length < 10) {
      errors.push({ line, message: rawPhone ? `Phone "${rawPhone}" doesn't look right.` : "No phone number." });
      continue;
    }
    if (seen.has(phone)) {
      duplicatesInFile++;
      continue;
    }
    seen.add(phone);

    const name = get(index.full_name) || [get(first), get(last)].filter(Boolean).join(" ");
    const extras = extraColumns.map(({ h, i }) => [h, get(i)] as const).filter(([, v]) => v);
    const notes = [get(index.notes), ...extras.map(([h, v]) => `${h}: ${v}`)].filter(Boolean).join("\n");
    const email = get(index.email);

    leads.push({
      line,
      full_name: name || "Name not given",
      phone,
      email: email || null,
      source: normalizeSource(get(index.source), defaultSource),
      notes: notes || null
    });
  }

  return { leads, errors, duplicatesInFile, unmappedColumns: extraColumns.map((c) => c.h) };
}
