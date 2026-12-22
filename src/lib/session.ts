import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_ORG_COOKIE = "brix4-org";

export type Role = "owner" | "manager" | "telecaller" | "field_agent";

export type Membership = { orgId: string; orgName: string; role: Role; subscriptionStatus: string | null };

export type Session = {
  userId: string;
  email: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  memberships: Membership[];
  org: Membership;
  canSeeAllLeads: boolean; // owner or manager
  isPlatformAdmin: boolean; // Brix4 staff (public.platform_admins)
};

/**
 * The signed-in user, their agencies, and the active one (from the brix4-org cookie, else the oldest).
 * Redirects to /login when signed out. Cached for the duration of a request.
 */
export const getSession = cache(async (): Promise<Session> => {
  const supabase = await createClient();
  // Verified JWT claims: no round trip to Supabase Auth when the project uses asymmetric signing keys.
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) redirect("/login");
  const user = { id: claims.sub, email: (claims.email as string | undefined) ?? null };

  const memberQuery = () =>
    supabase
      .from("organization_members")
      .select("org_id, role, created_at, organizations(name, subscription_status, kind)")
      .eq("user_id", user.id)
      .order("created_at")
      // A private owner's brix4.com account isn't an agency; the agent app ignores it.
      .then((r) => ({ ...r, data: r.data?.filter((m) => (m.organizations as unknown as { kind?: string } | null)?.kind !== "owner") ?? null }));
  const [first, { data: profile }, { data: isAdmin }] = await Promise.all([
    memberQuery(),
    supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).maybeSingle(),
    // Errors (e.g. migration not applied yet) leave data null, which reads as "not an admin".
    supabase.rpc("is_platform_admin")
  ]);
  let { data: memberRows, error } = first;
  if (!error && !memberRows?.length) {
    // Sign-up doesn't create an agency (buyers on brix4.com don't need one). Agents get theirs on first visit.
    const { error: ensureError } = await supabase.rpc("ensure_my_agency");
    if (!ensureError) ({ data: memberRows, error } = await memberQuery());
  }
  if (error) throw error;

  const memberships: Membership[] = (memberRows ?? []).map((m) => ({
    orgId: m.org_id,
    role: m.role as Role,
    orgName: (m.organizations as unknown as { name: string } | null)?.name ?? "My agency",
    subscriptionStatus: (m.organizations as unknown as { subscription_status?: string } | null)?.subscription_status ?? null
  }));
  if (memberships.length === 0) {
    // ensure_my_agency() failed, so the migrations probably weren't applied.
    throw new Error("Your account isn't linked to an agency. Check that all Supabase migrations have been applied.");
  }

  const preferred = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  const org = memberships.find((m) => m.orgId === preferred) ?? memberships[0];

  return {
    userId: user.id,
    email: user.email,
    fullName: profile?.full_name ?? null,
    avatarUrl: profile?.avatar_url ?? null,
    memberships,
    org,
    canSeeAllLeads: org.role === "owner" || org.role === "manager",
    isPlatformAdmin: isAdmin === true
  };
});
