import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

// Platform admin (Brix4 staff) data. Every query goes through admin_* database functions, which refuse
// anyone not in public.platform_admins, so these work with the normal signed-in client.

export { PLANS, SUBSCRIPTION_STATUSES } from "@/lib/admin-constants";
import { SUBSCRIPTION_STATUSES } from "@/lib/admin-constants";

export type Overview = {
  agencies: number;
  users: number;
  active_7d: number;
  active_30d: number;
  new_agencies_30d: number;
  leads: number;
  leads_30d: number;
  listings: number;
  listings_available: number;
  agent_sites: number;
  by_status: Record<string, number>;
  by_plan: Record<string, number>;
  listings_by_type: Record<string, number>;
  leads_by_source: Record<string, number>;
  leads_by_status: Record<string, number>;
  users_by_city: { city: string; n: number }[];
  signups_by_week: { week: string; n: number }[];
};

export type AdminAgency = {
  id: string;
  name: string;
  slug: string | null;
  city: string | null;
  phone: string | null;
  plan: string;
  subscription_status: string;
  plan_ends_at: string | null;
  admin_notes: string | null;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  members: number;
  leads: number;
  leads_30d: number;
  listings: number;
  last_active: string | null;
  verified: boolean;
};

export type AdminUser = {
  id: string;
  full_name: string | null;
  email: string | null;
  agencies: string | null;
  roles: string | null;
  created_at: string | null;
  last_seen_at: string | null;
  last_city: string | null;
  last_region: string | null;
  last_platform: string | null;
  is_admin: boolean;
};

export type AdminListing = {
  id: string;
  title: string;
  property_type: string;
  listing_kind: string;
  status: string;
  city: string;
  locality: string | null;
  price: number;
  bedrooms: number | null;
  area_sqft: number | null;
  is_public: boolean;
  photos: number;
  has_location: boolean;
  created_at: string;
  org_id: string;
  agency: string;
  verified: boolean;
  reviewed: boolean;
  open_reports: number;
};

export type AdminReport = {
  id: string;
  property_id: string;
  title: string;
  agency: string;
  reason: string;
  details: string | null;
  reporter_phone: string | null;
  created_at: string;
};

export type AdminDuplicate = { group_key: string; id: string; title: string; agency: string; price: number; created_at: string };

export type AdminReview = {
  id: string;
  agency: string;
  rating: number;
  reviewer_name: string;
  reviewer_phone: string;
  comment: string | null;
  hidden: boolean;
  created_at: string;
};

export type AdminMember = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  joined_at: string;
  last_seen_at: string | null;
  last_city: string | null;
  last_platform: string | null;
};

/** 404 for everyone except platform admins, so the admin area doesn't reveal itself. */
export async function requirePlatformAdmin() {
  const session = await getSession();
  if (!session.isPlatformAdmin) notFound();
  return session;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const getOverview = () => rpc<Overview>("admin_overview");
export const getAgencies = () => rpc<AdminAgency[]>("admin_agencies");
export const getUsers = () => rpc<AdminUser[]>("admin_users");
export const getAgencyMembers = (orgId: string) => rpc<AdminMember[]>("admin_agency_members", { p_org: orgId });

export const LISTING_QUEUES = [
  { value: "", label: "All" },
  { value: "unreviewed", label: "To review" },
  { value: "reported", label: "Reported" },
  { value: "verified", label: "Verified" }
] as const;

export type ListingFilters = { type?: string; kind?: string; status?: string; city?: string; org?: string; queue?: string };

export const getListings = (f: ListingFilters, limit = 200) =>
  rpc<AdminListing[]>("admin_listings", {
    p_type: f.type || null,
    p_kind: f.kind || null,
    p_status: f.status || null,
    p_city: f.city?.trim() || null,
    p_org: f.org || null,
    p_limit: limit,
    p_queue: LISTING_QUEUES.some((q) => q.value && q.value === f.queue) ? f.queue : null
  });

export const getReports = () => rpc<AdminReport[]>("admin_reports");
export const getDuplicates = () => rpc<AdminDuplicate[]>("admin_duplicates");
export const getAgencyReviews = () => rpc<AdminReview[]>("admin_agency_reviews");

export type AdminLocalityReview = { id: string; city: string; locality: string; rating: number; reviewer_name: string; comment: string | null; hidden: boolean; created_at: string };
export const getLocalityReviewsForAdmin = () => rpc<AdminLocalityReview[]>("admin_locality_reviews");

export function statusTone(status: string) {
  return SUBSCRIPTION_STATUSES.find((s) => s.value === status) ?? { value: status, label: status, tone: "" };
}

/** "3 days ago" style, for last-active columns. */
export function timeAgo(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "Never";
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000);
  if (minutes < 2) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.round(days / 30);
  return months < 12 ? `${months} mo ago` : `${Math.round(months / 12)} yr ago`;
}

/** Request time for server pages (a helper so render code stays free of direct Date.now calls). */
export const requestTime = () => Date.now();
