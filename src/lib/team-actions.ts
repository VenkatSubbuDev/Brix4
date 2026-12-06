"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ACTIVE_ORG_COOKIE, getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type TeamState = { ok?: boolean; error?: string; message?: string; link?: string };

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVITE_ROLES = ["manager", "telecaller", "field_agent"];
const ROLES = ["owner", ...INVITE_ROLES];

/** The link to send the invitee, on the main domain. */
function inviteLink(token: string) {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000";
  const local = root.startsWith("localhost");
  return `${local ? "http" : "https"}://${root}/join/${token}`;
}

export async function inviteMember(_prev: TeamState, fd: FormData): Promise<TeamState> {
  const session = await getSession();
  if (!session.canSeeAllLeads) return { error: "Only owners and managers can invite." };
  const email = str(fd, "email").toLowerCase();
  const role = str(fd, "role");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  if (!INVITE_ROLES.includes(role)) return { error: "Pick a role." };
  if (role === "manager" && session.org.role !== "owner") return { error: "Only the owner can invite managers." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("org_invites")
    .insert({ org_id: session.org.orgId, email, role })
    .select("token")
    .single();
  if (error) {
    if (error.code === "23505") {
      // Already invited: hand back the same link.
      const { data: existing } = await supabase
        .from("org_invites")
        .select("token")
        .eq("org_id", session.org.orgId)
        .eq("email", email)
        .is("accepted_at", null)
        .maybeSingle();
      if (existing) return { ok: true, message: `${email} is already invited. Send them this link again.`, link: inviteLink(existing.token) };
    }
    return { error: error.message };
  }
  revalidatePath("/dashboard/team");
  return { ok: true, message: `Invite ready for ${email}. Send them this link.`, link: inviteLink(data.token) };
}

export async function cancelInvite(fd: FormData) {
  const session = await getSession();
  const id = str(fd, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("org_invites").delete().eq("id", id).eq("org_id", session.org.orgId);
  revalidatePath("/dashboard/team");
}

export async function changeRole(_prev: TeamState, fd: FormData): Promise<TeamState> {
  const session = await getSession();
  if (session.org.role !== "owner") return { error: "Only the owner can change roles." };
  const userId = str(fd, "user_id");
  const role = str(fd, "role");
  if (!UUID.test(userId) || !ROLES.includes(role)) return { error: "Pick a role." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .update({ role })
    .eq("org_id", session.org.orgId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) return { error: /at least one owner/i.test(error.message) ? "The agency needs at least one owner." : error.message };
  if (!data?.length) return { error: "Couldn't change that role." };
  revalidatePath("/dashboard/team");
  return { ok: true, message: "Role updated." };
}

export async function removeMember(_prev: TeamState, fd: FormData): Promise<TeamState> {
  const session = await getSession();
  if (session.org.role !== "owner") return { error: "Only the owner can remove people." };
  const userId = str(fd, "user_id");
  if (!UUID.test(userId)) return { error: "Unknown member." };
  if (userId === session.userId) return { error: "You can't remove yourself." };
  const supabase = await createClient();
  // Their open leads go back to the unassigned pool so nothing is lost.
  await supabase
    .from("leads")
    .update({ assigned_to: null })
    .eq("org_id", session.org.orgId)
    .eq("assigned_to", userId)
    .not("status", "in", "(won,lost)");
  const { error } = await supabase.from("organization_members").delete().eq("org_id", session.org.orgId).eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/dashboard/team");
  return { ok: true, message: "Removed. Their open leads are now unassigned." };
}

/** Moves open leads from one person (or the unassigned pool) to another. */
export async function reassignLeads(_prev: TeamState, fd: FormData): Promise<TeamState> {
  const session = await getSession();
  if (!session.canSeeAllLeads) return { error: "Only owners and managers can move leads." };
  const from = str(fd, "from");
  const to = str(fd, "to");
  if (from === to) return { error: "Pick two different people." };
  if ((from !== "unassigned" && !UUID.test(from)) || (to !== "unassigned" && !UUID.test(to))) return { error: "Pick who to move leads from and to." };
  const supabase = await createClient();
  let query = supabase
    .from("leads")
    .update({ assigned_to: to === "unassigned" ? null : to })
    .eq("org_id", session.org.orgId)
    .not("status", "in", "(won,lost)");
  query = from === "unassigned" ? query.is("assigned_to", null) : query.eq("assigned_to", from);
  const { data, error } = await query.select("id");
  if (error) return { error: error.message };
  revalidatePath("/dashboard/team");
  revalidatePath("/dashboard/leads");
  const n = data?.length ?? 0;
  return { ok: true, message: n ? `Moved ${n} open lead${n === 1 ? "" : "s"}.` : "No open leads to move." };
}

export async function acceptInvite(_prev: TeamState, fd: FormData): Promise<TeamState> {
  const token = str(fd, "token");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error) return { error: error.message };
  (await cookies()).set(ACTIVE_ORG_COOKIE, data as string, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}
