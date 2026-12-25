// Data for the "More tools" screens (rentals, campaigns, messages, reports, team, settings).
// Same tables and database functions as the web pages in src/app/dashboard/*; RLS decides who sees what.
import { OPEN_STATUSES, parseIndianAmount, startOfIstDay, type MessageTemplate } from "./shared";
import { supabase } from "./supabase";

const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Whole days from today (India) to a YYYY-MM-DD date (same as the web's daysUntil). */
export function daysUntil(date: string, now = new Date()) {
  const today = new Date(now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  return Math.round((new Date(date).getTime() - today.getTime()) / 86400000);
}

/** YYYY-MM-DD plus whole months, minus a day (an 11-month agreement from 1 Jan ends 30 Nov). */
export function agreementEnd(start: string, months: number) {
  const [y, m, d] = start.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, d) - 86400000);
  return end.toISOString().slice(0, 10);
}

export function firstOfNextMonth(now = new Date()) {
  const [y, m] = istToday().split("-").map(Number);
  void now;
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}

export const todayInIndia = istToday;

/** "15-01-2027" or "15/1/2027" -> "2027-01-15". */
export function parseDayMonthYear(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m.map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Rentals
// ---------------------------------------------------------------------------

export type Rental = {
  id: string;
  tenant_name: string;
  tenant_phone: string | null;
  landlord_name: string | null;
  landlord_phone: string | null;
  monthly_rent: number;
  deposit: number | null;
  start_date: string;
  end_date: string;
  commission_amount: number | null;
  commission_received: boolean;
  status: "active" | "renewed" | "ended";
  notes: string | null;
  properties: { id: string; title: string; locality: string | null } | null;
};

const RENTAL_COLUMNS =
  "id, tenant_name, tenant_phone, landlord_name, landlord_phone, monthly_rent, deposit, start_date, end_date, commission_amount, commission_received, status, notes, properties(id, title, locality)";

export async function listRentals(orgId: string, tab: "active" | "past") {
  let q = supabase.from("rentals").select(RENTAL_COLUMNS).eq("org_id", orgId);
  q = tab === "active" ? q.eq("status", "active").order("end_date") : q.neq("status", "active").order("end_date", { ascending: false });
  const { data, error } = await q.limit(500);
  if (error) throw error;
  return ((data ?? []) as unknown as Rental[]).map((r) => ({
    ...r,
    monthly_rent: Number(r.monthly_rent),
    deposit: r.deposit == null ? null : Number(r.deposit),
    commission_amount: r.commission_amount == null ? null : Number(r.commission_amount)
  }));
}

export type NewRental = {
  tenant_name: string;
  tenant_phone: string;
  landlord_name: string;
  landlord_phone: string;
  monthly_rent: string;
  deposit: string;
  commission: string;
  start_date: string;
  end_date: string;
};

/** Same checks as the web's createRental. Returns an error message, or null when saved. */
export async function createRental(orgId: string, r: NewRental): Promise<string | null> {
  const rent = parseIndianAmount(r.monthly_rent);
  const deposit = r.deposit.trim() ? parseIndianAmount(r.deposit) : null;
  const commission = r.commission.trim() ? parseIndianAmount(r.commission) : null;
  if (!r.tenant_name.trim()) return "Enter the tenant's name.";
  if (!rent) return "Enter the monthly rent, like 45000.";
  if (r.deposit.trim() && deposit == null) return "Enter the deposit like 2 L or 150000.";
  if (r.commission.trim() && commission == null) return "Enter the commission like 45000.";
  if (r.end_date <= r.start_date) return "The end date must be after the start date.";
  const { error } = await supabase.from("rentals").insert({
    org_id: orgId,
    tenant_name: r.tenant_name.trim().slice(0, 120),
    tenant_phone: r.tenant_phone.trim().slice(0, 20) || null,
    landlord_name: r.landlord_name.trim().slice(0, 120) || null,
    landlord_phone: r.landlord_phone.trim().slice(0, 20) || null,
    monthly_rent: rent,
    deposit,
    commission_amount: commission,
    start_date: r.start_date,
    end_date: r.end_date,
    status: "active"
  });
  return error ? error.message : null;
}

export async function setRentalStatus(orgId: string, id: string, status: Rental["status"]) {
  const { error } = await supabase.from("rentals").update({ status }).eq("id", id).eq("org_id", orgId);
  if (error) throw error;
}

export async function markCommissionReceived(orgId: string, id: string) {
  const { error } = await supabase.from("rentals").update({ commission_received: true }).eq("id", id).eq("org_id", orgId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Campaigns
// ---------------------------------------------------------------------------

export type Campaign = {
  id: string;
  title: string;
  source: string | null;
  budget: number | null;
  started_on: string;
  ended_on: string | null;
  notes: string | null;
  leads: number;
  won: number;
};

export async function getCampaigns(orgId: string): Promise<Campaign[]> {
  const [{ data: rows, error }, { data: results }] = await Promise.all([
    supabase.from("campaigns").select("id, title, source, budget, started_on, ended_on, notes").eq("org_id", orgId).order("started_on", { ascending: false }),
    supabase.rpc("campaign_results", { p_org: orgId })
  ]);
  if (error) throw error;
  const byId = new Map(((results ?? []) as { id: string; leads: number; won: number }[]).map((r) => [r.id, r]));
  return (rows ?? []).map((c) => ({
    ...c,
    budget: c.budget == null ? null : Number(c.budget),
    leads: Number(byId.get(c.id)?.leads ?? 0),
    won: Number(byId.get(c.id)?.won ?? 0)
  }));
}

export async function addCampaign(orgId: string, c: { title: string; source: string; budget: string; started_on: string; notes: string }) {
  if (!c.title.trim()) return "Give the campaign a name.";
  if (!c.source) return "Pick where the leads come from.";
  const budget = c.budget.trim() ? parseIndianAmount(c.budget) : null;
  if (c.budget.trim() && budget == null) return "Enter the amount spent, e.g. 15000 or 1.5 lakh.";
  const { error } = await supabase.from("campaigns").insert({
    org_id: orgId,
    title: c.title.trim().slice(0, 120),
    source: c.source,
    channel: c.source,
    budget,
    started_on: c.started_on,
    notes: c.notes.trim().slice(0, 1000) || null,
    status: "active"
  });
  return error ? error.message : null;
}

export async function endCampaign(id: string) {
  const { error } = await supabase.from("campaigns").update({ ended_on: istToday() }).eq("id", id);
  if (error) throw error;
}

export async function deleteCampaign(id: string) {
  const { error } = await supabase.from("campaigns").delete().eq("id", id);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Messages (buyer chats from brix4.com)
// ---------------------------------------------------------------------------

export type Conversation = {
  id: string;
  lead_id: string | null;
  title: string;
  buyer_name: string;
  property_id: string | null;
  last_message_at: string;
  buyer_read_at: string;
  agency_read_at: string | null;
  organizations: { name: string } | null;
};
const CHAT_COLUMNS = "id, lead_id, title, buyer_name, property_id, last_message_at, buyer_read_at, agency_read_at, organizations(name)";
export type ChatMessage = { id: string; from_buyer: boolean; body: string; created_at: string };

export const unreadForAgency = (c: Conversation) => !c.agency_read_at || c.last_message_at > c.agency_read_at;

export const unreadForBuyer = (c: Conversation) => c.last_message_at > c.buyer_read_at;

/** The home seeker's own chats (web: /account). */
export async function buyerConversations(userId: string) {
  const { data, error } = await supabase
    .from("conversations")
    .select(CHAT_COLUMNS)
    .eq("buyer_id", userId)
    .order("last_message_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as unknown as Conversation[];
}

export async function orgConversations(orgId: string) {
  const { data, error } = await supabase
    .from("conversations")
    .select(CHAT_COLUMNS)
    .eq("org_id", orgId)
    .order("last_message_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as Conversation[];
}

export async function getChat(id: string) {
  const [{ data: conv, error }, { data: messages }] = await Promise.all([
    supabase.from("conversations").select(CHAT_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("messages").select("id, from_buyer, body, created_at").eq("conversation_id", id).order("created_at").limit(500)
  ]);
  if (error) throw error;
  if (!conv) return null;
  supabase.rpc("mark_conversation_read", { p_conversation: id }).then(() => {});
  return { conversation: conv as unknown as Conversation, messages: (messages ?? []) as ChatMessage[] };
}

/** An agent's chat with a lead: its id if there is one, and whether a message can reach the lead at all. */
export async function findLeadChat(leadId: string): Promise<{ id: string | null; canMessage: boolean }> {
  const { data, error } = await supabase.rpc("lead_chat", { p_lead: leadId });
  if (error) throw error;
  const r = (data as { conversation_id: string | null; can_message: boolean }[] | null)?.[0];
  return { id: r?.conversation_id ?? null, canMessage: r?.can_message ?? false };
}

/** Returns the chat's id. The first message opens the chat. */
export async function messageLead(leadId: string, body: string): Promise<string> {
  const { data, error } = await supabase.rpc("message_lead", { p_lead: leadId, p_body: body });
  if (error) throw error;
  return data as string;
}

/** A home seeker's chat about a listing. */
export async function findListingChat(userId: string, propertyId: string): Promise<{ id: string | null; canMessage: boolean }> {
  const { data, error } = await supabase.from("conversations").select("id").eq("buyer_id", userId).eq("property_id", propertyId).maybeSingle();
  if (error) throw error;
  return { id: (data?.id as string | undefined) ?? null, canMessage: true };
}

export async function startChat(propertyId: string, d: { name: string; phone: string }, body: string): Promise<string> {
  const { data, error } = await supabase.rpc("start_chat", { p_property_id: propertyId, p_name: d.name, p_phone: d.phone, p_body: body });
  if (error) throw error;
  return data as string;
}

export async function sendChatMessage(conversationId: string, body: string) {
  const { error } = await supabase.rpc("send_chat_message", { p_conversation: conversationId, p_body: body.trim().slice(0, 2000) });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Reports (real numbers; the web page still shows sample data)
// ---------------------------------------------------------------------------

export type Report = {
  leadsThisMonth: number;
  bySource: { source: string; leads: number; won: number }[];
  byStage: Record<string, number>;
  qualified: number;
  hot: number;
  visitsDone: number;
  visitsBooked: number;
  wonThisMonth: number;
  avgDaysToWin: number | null;
};

export async function getReport(orgId: string, days: number): Promise<Report> {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const [leadsRes, openRes, visitsRes] = await Promise.all([
    supabase.from("leads").select("source, status, created_at, updated_at").eq("org_id", orgId).gte("created_at", since).limit(5000),
    supabase.from("leads").select("status, lead_score, is_qualified").eq("org_id", orgId).in("status", OPEN_STATUSES).limit(5000),
    supabase.from("visits").select("status").eq("org_id", orgId).gte("scheduled_for", since).limit(5000)
  ]);
  if (leadsRes.error) throw leadsRes.error;
  if (openRes.error) throw openRes.error;
  const leads = (leadsRes.data ?? []) as { source: string | null; status: string; created_at: string; updated_at: string }[];
  const open = (openRes.data ?? []) as { status: string; lead_score: number | null; is_qualified: boolean | null }[];
  const sources = new Map<string, { leads: number; won: number }>();
  for (const l of leads) {
    const key = l.source ?? "other";
    const s = sources.get(key) ?? { leads: 0, won: 0 };
    s.leads++;
    if (l.status === "won") s.won++;
    sources.set(key, s);
  }
  const byStage: Record<string, number> = {};
  for (const l of open) byStage[l.status] = (byStage[l.status] ?? 0) + 1;
  for (const l of leads) if (l.status === "won" || l.status === "lost") byStage[l.status] = (byStage[l.status] ?? 0) + 1;
  const won = leads.filter((l) => l.status === "won");
  const visits = (visitsRes.data ?? []) as { status: string }[];
  return {
    leadsThisMonth: leads.length,
    bySource: [...sources.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.leads - a.leads),
    byStage,
    qualified: open.filter((l) => l.is_qualified).length,
    hot: open.filter((l) => (l.lead_score ?? 0) >= 70).length,
    visitsDone: visits.filter((v) => v.status === "completed").length,
    visitsBooked: visits.length,
    wonThisMonth: won.length,
    avgDaysToWin: won.length
      ? Math.round(won.reduce((n, l) => n + (new Date(l.updated_at).getTime() - new Date(l.created_at).getTime()) / 86400000, 0) / won.length)
      : null
  };
}

export type MyPerformance = {
  openLeads: number;
  overdue: number;
  leadsAdded: number;
  calls: number;
  connected: number;
  whatsapps: number;
  visitsDone: number;
  visitsAhead: number;
  won: number;
  deals: number;
};

/** One person's own numbers, counted like team_performance (which only owners and managers can call). */
export async function getMyPerformance(orgId: string, userId: string, days: number): Promise<MyPerformance> {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const now = new Date().toISOString();
  const head = { count: "exact", head: true } as const;
  const leads = () => supabase.from("leads").select("id", head).eq("org_id", orgId);
  const logs = () => supabase.from("lead_interactions").select("id", head).eq("org_id", orgId).eq("created_by", userId).gte("created_at", since);
  const visits = () =>
    supabase.from("visits").select("id", head).eq("org_id", orgId).or(`assigned_to.eq.${userId},and(assigned_to.is.null,created_by.eq.${userId})`);
  const results = await Promise.all([
    leads().eq("assigned_to", userId).in("status", OPEN_STATUSES),
    leads().eq("assigned_to", userId).in("status", OPEN_STATUSES).lt("next_follow_up_at", startOfIstDay().toISOString()),
    leads().eq("created_by", userId).gte("created_at", since),
    logs().eq("kind", "call"),
    logs().eq("kind", "call").eq("outcome", "connected"),
    logs().eq("kind", "whatsapp"),
    visits().eq("status", "completed").gte("scheduled_for", since),
    visits().eq("status", "scheduled").gte("scheduled_for", now),
    logs().eq("kind", "status_change").like("note", "%→ won%"),
    supabase.from("deals").select("id, leads!inner(assigned_to)", head).eq("org_id", orgId).eq("leads.assigned_to", userId).neq("status", "cancelled").gte("created_at", since)
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message || "Couldn't load your numbers.");
  const [openLeads, overdue, leadsAdded, calls, connected, whatsapps, visitsDone, visitsAhead, won, deals] = results.map((r) => r.count ?? 0);
  return { openLeads, overdue, leadsAdded, calls, connected, whatsapps, visitsDone, visitsAhead, won, deals };
}

/** profiles.email_new_enquiries: the email owners and managers get for each new enquiry. */
export async function getEnquiryEmails(userId: string) {
  const { data, error } = await supabase.from("profiles").select("email_new_enquiries").eq("id", userId).maybeSingle();
  if (error) throw error;
  return (data?.email_new_enquiries as boolean | undefined) ?? true;
}

export async function setEnquiryEmails(userId: string, on: boolean) {
  const { error } = await supabase.from("profiles").update({ email_new_enquiries: on }).eq("id", userId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------

export type MemberStats = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  last_seen_at: string | null;
  open_leads: number;
  overdue: number;
  due_today: number;
  calls: number;
  connected_calls: number;
  whatsapps: number;
  visits_done: number;
  won: number;
};
export type Invite = { id: string; email: string; role: string; token: string; created_at: string };

export async function getTeam(orgId: string, days: number) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const [perf, invites] = await Promise.all([
    supabase.rpc("team_performance", { p_org: orgId, p_since: since }),
    supabase.from("org_invites").select("id, email, role, token, created_at").eq("org_id", orgId).is("accepted_at", null).order("created_at", { ascending: false })
  ]);
  if (perf.error) throw perf.error;
  const num = (v: unknown) => Number(v ?? 0);
  const members = ((perf.data ?? []) as MemberStats[]).map((m) => ({
    ...m,
    open_leads: num(m.open_leads),
    overdue: num(m.overdue),
    due_today: num(m.due_today),
    calls: num(m.calls),
    connected_calls: num(m.connected_calls),
    whatsapps: num(m.whatsapps),
    visits_done: num(m.visits_done),
    won: num(m.won)
  }));
  return { members, invites: (invites.data ?? []) as Invite[] };
}

/** Link the invitee opens (agent.brix4.com/join/<token>). */
export const inviteLink = (token: string) => `https://agent.${process.env.EXPO_PUBLIC_ROOT_DOMAIN || "brix4.com"}/join/${token}`;

export async function inviteMember(orgId: string, email: string, role: string): Promise<{ link?: string; error?: string; again?: boolean }> {
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { error: "Enter a valid email address." };
  const { data, error } = await supabase.from("org_invites").insert({ org_id: orgId, email: clean, role }).select("token").single();
  if (!error) return { link: inviteLink(data.token) };
  if (error.code === "23505") {
    const { data: existing } = await supabase.from("org_invites").select("token").eq("org_id", orgId).eq("email", clean).is("accepted_at", null).maybeSingle();
    if (existing) return { link: inviteLink(existing.token), again: true };
  }
  return { error: error.code === "42501" ? "Only owners can invite managers." : error.message };
}

export async function cancelInvite(orgId: string, id: string) {
  const { error } = await supabase.from("org_invites").delete().eq("id", id).eq("org_id", orgId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export type AgencySettings = {
  name: string;
  slug: string | null;
  city: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  rera_agent_number: string | null;
  about: string | null;
  plan: string;
};

export async function getAgencySettings(orgId: string) {
  const { data, error } = await supabase
    .from("organizations")
    .select("name, slug, city, phone, whatsapp_number, rera_agent_number, about, plan")
    .eq("id", orgId)
    .maybeSingle();
  if (error) throw error;
  return data as AgencySettings | null;
}

/** Owners only (column grants + RLS also enforce it). */
export async function saveAgencySettings(orgId: string, s: AgencySettings): Promise<string | null> {
  if (!s.name.trim()) return "Enter the agency name.";
  const slug = s.slug ? s.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") : null;
  if (slug && slug.length < 3) return "Site address needs at least 3 letters or numbers.";
  const { data, error } = await supabase
    .from("organizations")
    .update({
      name: s.name.trim(),
      slug: slug || null,
      city: s.city?.trim() || null,
      phone: s.phone?.trim() || null,
      whatsapp_number: s.whatsapp_number?.trim() || null,
      rera_agent_number: s.rera_agent_number?.trim() || null,
      about: s.about?.trim().slice(0, 1000) || null
    })
    .eq("id", orgId)
    .select("id");
  if (error) return error.code === "23505" ? `“${slug}” is already taken. Try another site address.` : error.message;
  if (!data?.length) return "Only the agency owner can change these.";
  return null;
}

export async function getSavedTemplates(orgId: string): Promise<MessageTemplate[]> {
  const { data } = await supabase.from("message_templates").select("id, name, body").eq("org_id", orgId).order("created_at");
  return (data ?? []) as MessageTemplate[];
}

export async function saveTemplate(orgId: string, name: string, body: string) {
  if (!name.trim() || !body.trim()) return "Give the template a name and a message.";
  if (body.length > 1000) return "Keep the message under 1000 characters.";
  const { error } = await supabase.from("message_templates").insert({ org_id: orgId, name: name.trim(), body: body.trim() });
  return error ? error.message : null;
}

export async function deleteTemplate(orgId: string, id: string) {
  await supabase.from("message_templates").delete().eq("id", id).eq("org_id", orgId);
}

/** Lead import address for portals and ads (owners and managers). */
export async function getInboundAddress(orgId: string, rotate = false) {
  const { data, error } = await supabase.rpc("get_inbound_key", { p_org: orgId, p_rotate: rotate });
  if (error || !data) return null;
  return `https://agent.${process.env.EXPO_PUBLIC_ROOT_DOMAIN || "brix4.com"}/api/inbound/${data as string}`;
}
