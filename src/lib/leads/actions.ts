"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fromIstInputValue, followUpPreset, normalizeIndianPhone } from "@/lib/format";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import {
  CALL_OUTCOMES,
  INTENT_LEVELS,
  INTERACTION_KINDS,
  LEAD_TIMELINES,
  PROPERTY_TYPES,
  isQualified,
  isLeadSource,
  isLeadStatus,
  type LeadSource
} from "./constants";
import { parseCsv, rowsToLeads } from "./csv";
import { getTeam } from "./queries";

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  existingLeadId?: string;
  importSummary?: { added: number; alreadyInBrix4: number; duplicatesInFile: number; errors: { line: number; message: string }[] };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const optional = (fd: FormData, key: string) => str(fd, key) || null;
const int = (fd: FormData, key: string) => {
  const n = Number.parseInt(str(fd, key), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
/** Budget fields are entered in lakh: "85" -> 8500000, "1.5" -> 150000. */
const lakh = (fd: FormData, key: string) => {
  const n = Number.parseFloat(str(fd, key));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100000) : null;
};

function revalidateLeads(leadId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/leads");
  if (leadId) revalidatePath(`/dashboard/leads/${leadId}`);
}

/** Assignee must be someone in the current agency (or nobody). */
async function validAssignee(orgId: string, value: string | null) {
  if (!value) return null;
  const team = await getTeam(orgId);
  return team.some((m) => m.userId === value) ? value : undefined;
}

function nextFollowUp(fd: FormData): { value: string | null; error?: string } {
  const preset = str(fd, "follow_up_preset");
  if (preset && preset !== "custom" && preset !== "none") {
    const days = Number.parseInt(preset, 10);
    if (Number.isFinite(days) && days > 0 && days <= 60) return { value: followUpPreset(days).toISOString() };
  }
  const custom = str(fd, "next_follow_up_at");
  if (!custom || preset === "none") return { value: null };
  const iso = fromIstInputValue(custom);
  return iso ? { value: iso } : { value: null, error: "Pick a valid follow-up date and time." };
}

function requirementFromForm(fd: FormData) {
  const types = fd.getAll("property_types").filter((t): t is string => PROPERTY_TYPES.some((p) => p.value === t));
  const localities = str(fd, "localities")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const possession = str(fd, "possession");
  const req = {
    intent: str(fd, "intent") === "rent" ? ("rent" as const) : ("buy" as const),
    property_types: types,
    bhk_min: int(fd, "bhk_min"),
    bhk_max: int(fd, "bhk_max"),
    budget_min: lakh(fd, "budget_min_lakh"),
    budget_max: lakh(fd, "budget_max_lakh"),
    localities,
    possession: possession === "ready" || possession === "under_construction" ? possession : ("any" as const)
  };
  const hasAny =
    types.length > 0 || localities.length > 0 || req.bhk_min !== null || req.bhk_max !== null || req.budget_min !== null || req.budget_max !== null;
  if (req.bhk_min !== null && req.bhk_max !== null && req.bhk_min > req.bhk_max) return { error: "BHK 'from' is more than 'to'." };
  if (req.budget_min !== null && req.budget_max !== null && req.budget_min > req.budget_max) {
    return { error: "Budget 'from' is more than 'to'." };
  }
  return { req: hasAny ? req : null };
}

type LeadFields = {
  full_name: string;
  phone: string | null;
  email: string | null;
  source: LeadSource | null;
  assigned_to: string | null;
  property_id: string | null;
  notes: string | null;
};

async function leadFieldsFromForm(fd: FormData, orgId: string): Promise<{ fields?: LeadFields; error?: string }> {
  const full_name = str(fd, "full_name");
  const phone = optional(fd, "phone");
  if (!full_name) return { error: "Enter the lead's name." };
  if (phone && (normalizeIndianPhone(phone)?.replace(/\D/g, "").length ?? 0) < 10) {
    return { error: "That phone number looks too short." };
  }
  const source = str(fd, "source");
  const assigned = await validAssignee(orgId, optional(fd, "assigned_to"));
  if (assigned === undefined) return { error: "Pick someone from your team to assign this lead to." };
  const property = optional(fd, "property_id");

  return {
    fields: {
      full_name,
      phone,
      email: optional(fd, "email"),
      source: isLeadSource(source) ? source : null,
      assigned_to: assigned,
      property_id: property && UUID.test(property) ? property : null,
      notes: optional(fd, "notes")
    }
  };
}

/** Postgres unique violation on (org_id, phone_normalized): point to the existing lead if this user can see it. */
async function duplicatePhoneError(orgId: string, phone: string | null): Promise<ActionState> {
  const supabase = await createClient();
  const normalized = normalizeIndianPhone(phone);
  const { data } = normalized
    ? await supabase.from("leads").select("id, full_name").eq("org_id", orgId).eq("phone_normalized", normalized).maybeSingle()
    : { data: null };
  return data
    ? { error: `${data.full_name} already has this phone number.`, existingLeadId: data.id }
    : { error: "This phone number is already a lead in your agency, assigned to someone else. Ask your manager." };
}

export async function createLead(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const session = await getSession();
  const orgId = session.org.orgId;

  const { fields, error } = await leadFieldsFromForm(fd, orgId);
  if (!fields) return { error };
  const followUp = nextFollowUp(fd);
  if (followUp.error) return { error: followUp.error };
  const requirement = requirementFromForm(fd);
  if ("error" in requirement) return { error: requirement.error };

  // Telecallers and field agents only see leads assigned to or created by them, so default to themselves.
  if (!fields.assigned_to && !session.canSeeAllLeads) fields.assigned_to = session.userId;

  const supabase = await createClient();
  const { data, error: insertError } = await supabase
    .from("leads")
    .insert({ ...fields, org_id: orgId, next_follow_up_at: followUp.value })
    .select("id")
    .single();

  if (insertError) {
    if (insertError.code === "23505") return duplicatePhoneError(orgId, fields.phone);
    return { error: insertError.message };
  }

  if (requirement.req) {
    const { error: reqError } = await supabase.from("requirements").insert({ ...requirement.req, org_id: orgId, lead_id: data.id });
    if (reqError) return { error: `Lead saved, but the requirement wasn't: ${reqError.message}` };
  }

  revalidateLeads();
  redirect(`/dashboard/leads/${data.id}`);
}

export async function updateLead(leadId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!UUID.test(leadId)) return { error: "Lead not found." };
  const session = await getSession();
  const orgId = session.org.orgId;

  const { fields, error } = await leadFieldsFromForm(fd, orgId);
  if (!fields) return { error };
  const followUp = nextFollowUp(fd);
  if (followUp.error) return { error: followUp.error };
  const requirement = requirementFromForm(fd);
  if ("error" in requirement) return { error: requirement.error };

  const supabase = await createClient();
  const { data: updated, error: updateError } = await supabase
    .from("leads")
    .update({ ...fields, next_follow_up_at: followUp.value })
    .eq("id", leadId)
    .eq("org_id", orgId)
    .select("id");
  if (updateError) {
    if (updateError.code === "23505") return duplicatePhoneError(orgId, fields.phone);
    return { error: updateError.message };
  }
  if (!updated?.length) return { error: "You can't edit this lead." };

  // One active requirement per lead: update it, or add one.
  const { data: existing } = await supabase
    .from("requirements")
    .select("id")
    .eq("lead_id", leadId)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1);
  const reqId = existing?.[0]?.id;
  if (requirement.req) {
    const res = reqId
      ? await supabase.from("requirements").update(requirement.req).eq("id", reqId)
      : await supabase.from("requirements").insert({ ...requirement.req, org_id: orgId, lead_id: leadId });
    if (res.error) return { error: `Lead saved, but the requirement wasn't: ${res.error.message}` };
  } else if (reqId) {
    await supabase.from("requirements").update({ is_active: false }).eq("id", reqId);
  }

  revalidateLeads(leadId);
  return { ok: true, message: "Saved." };
}

export async function changeStatus(leadId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!UUID.test(leadId)) return { error: "Lead not found." };
  const session = await getSession();
  const status = str(fd, "status");
  if (!isLeadStatus(status)) return { error: "Pick a status." };
  const lostReason = str(fd, "lost_reason") === "Other" ? str(fd, "lost_reason_other") : str(fd, "lost_reason");
  if (status === "lost" && !lostReason) return { error: "Say why the lead was lost." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .update({ status, lost_reason: status === "lost" ? lostReason : null })
    .eq("id", leadId)
    .eq("org_id", session.org.orgId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can't edit this lead." };

  revalidateLeads(leadId);
  return { ok: true };
}

/** Log a call / WhatsApp / note, and optionally set the next follow-up, in one write. */
export async function logInteraction(leadId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!UUID.test(leadId)) return { error: "Lead not found." };
  const session = await getSession();

  const kind = str(fd, "kind") || "call";
  if (!INTERACTION_KINDS.some((k) => k.value === kind)) return { error: "Pick what you did." };
  const outcome = str(fd, "outcome");
  const validOutcome = kind === "call" && CALL_OUTCOMES.some((o) => o.value === outcome) ? outcome : null;
  const note = optional(fd, "note");
  if (!note && !validOutcome) return { error: kind === "call" ? "Pick how the call went, or add a note." : "Add a note." };
  const followUp = nextFollowUp(fd);
  if (followUp.error) return { error: followUp.error };

  const propertyId = str(fd, "property_id");
  const supabase = await createClient();
  const { error } = await supabase.from("lead_interactions").insert({
    org_id: session.org.orgId,
    lead_id: leadId,
    // Which listing a WhatsApp share was about (the database checks it is the same agency's).
    property_id: UUID.test(propertyId) ? propertyId : null,
    kind,
    outcome: validOutcome,
    note,
    next_follow_up_at: followUp.value
  });
  if (error) return { error: error.code === "42501" ? "You can't update this lead." : error.message };

  // First contact moves a new lead along the pipeline.
  if (validOutcome === "connected" || kind === "whatsapp") {
    await supabase.from("leads").update({ status: "contacted" }).eq("id", leadId).eq("status", "new");
  }

  revalidateLeads(leadId);
  return { ok: true, message: "Logged." };
}

/**
 * Qualification checklist. The database works out lead_score and is_qualified; a New or Contacted lead
 * that now qualifies moves to the Qualified stage. See docs/lead-pipeline.md.
 */
export async function saveQualification(leadId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!UUID.test(leadId)) return { error: "Lead not found." };
  const session = await getSession();
  const timeline = str(fd, "timeline");
  const intent = str(fd, "intent_level");
  const q = {
    budget_confirmed: fd.get("budget_confirmed") === "on",
    location_confirmed: fd.get("location_confirmed") === "on",
    funds_ready: fd.get("funds_ready") === "on",
    timeline: LEAD_TIMELINES.some((t) => t.value === timeline) ? (timeline as (typeof LEAD_TIMELINES)[number]["value"]) : null,
    intent_level: INTENT_LEVELS.some((t) => t.value === intent) ? (intent as (typeof INTENT_LEVELS)[number]["value"]) : null
  };
  const supabase = await createClient();
  const { data, error } = await supabase.from("leads").update(q).eq("id", leadId).eq("org_id", session.org.orgId).select("id, status");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can't edit this lead." };
  if (isQualified(q) && ["new", "contacted"].includes(data[0].status)) {
    await supabase.from("leads").update({ status: "qualified" }).eq("id", leadId).eq("org_id", session.org.orgId);
  }
  revalidateLeads(leadId);
  return { ok: true, message: "Saved." };
}

export async function importLeads(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const session = await getSession();
  const orgId = session.org.orgId;

  const file = fd.get("file");
  const pasted = str(fd, "pasted");
  const text = file instanceof File && file.size > 0 ? await file.text() : pasted;
  if (!text.trim()) return { error: "Choose a CSV file or paste the rows." };
  if (text.length > 5_000_000) return { error: "That file is too big. Split it into files under 5 MB." };

  const defaultSource = str(fd, "default_source");
  const assigned = await validAssignee(orgId, optional(fd, "assigned_to"));
  if (assigned === undefined) return { error: "Pick someone from your team to assign these leads to." };
  const assignee = assigned ?? (session.canSeeAllLeads ? null : session.userId);

  const parsed = rowsToLeads(parseCsv(text), isLeadSource(defaultSource) ? defaultSource : "other");
  if (parsed.leads.length === 0) {
    return { importSummary: { added: 0, alreadyInBrix4: 0, duplicatesInFile: parsed.duplicatesInFile, errors: parsed.errors } };
  }

  const supabase = await createClient();
  let added = 0;
  for (let i = 0; i < parsed.leads.length; i += 500) {
    const chunk = parsed.leads.slice(i, i + 500).map((l) => ({
      org_id: orgId,
      full_name: l.full_name,
      phone: l.phone,
      email: l.email,
      source: l.source,
      notes: l.notes,
      assigned_to: assignee
    }));
    // Phone numbers already in the agency are skipped, not overwritten.
    const { data, error } = await supabase
      .from("leads")
      .upsert(chunk, { onConflict: "org_id,phone_normalized", ignoreDuplicates: true })
      .select("id");
    if (error) {
      return {
        error: `Stopped after ${added} leads: ${error.message}`,
        importSummary: { added, alreadyInBrix4: 0, duplicatesInFile: parsed.duplicatesInFile, errors: parsed.errors }
      };
    }
    added += data?.length ?? 0;
  }

  revalidateLeads();
  return {
    ok: true,
    importSummary: {
      added,
      alreadyInBrix4: parsed.leads.length - added,
      duplicatesInFile: parsed.duplicatesInFile,
      errors: parsed.errors
    }
  };
}
