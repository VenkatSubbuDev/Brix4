"use server";

import { createClient } from "@/lib/supabase/server";
import type { InquiryState } from "@/lib/inquiry-actions";
import { REPORT_REASONS } from "@/lib/portal-format";

/** Contact form on a portal listing. The listing's agency gets the lead (database function submit_portal_inquiry). */
export async function submitPortalInquiry(propertyId: string, _prev: InquiryState, fd: FormData): Promise<InquiryState> {
  const get = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v.trim() : "";
  };
  // Bots fill every field; people don't see this one.
  if (get("company")) return { ok: true };

  const name = get("name");
  const phone = get("phone");
  if (!name) return { error: "Please enter your name." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Please enter a 10-digit mobile number." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_portal_inquiry", {
    p_property_id: propertyId,
    p_name: name,
    p_phone: phone,
    p_message: get("message").slice(0, 1000) || null
  });
  if (error) {
    if (error.message.includes("phone")) return { error: "Please enter a valid mobile number." };
    if (error.message.includes("no longer available")) return { error: "This property is no longer available." };
    if (error.message.includes("Sign in")) return { error: "Please sign in again, then send." };
    return { error: "Couldn't send. Please call or WhatsApp the agent instead." };
  }
  return { ok: true };
}

export type ReportState = { ok?: boolean; error?: string };
const REASONS: string[] = REPORT_REASONS.map((r) => r.value);

/** "Report this listing" on the portal. Brix4 staff see it in the admin review queue. */
export async function reportListing(propertyId: string, _prev: ReportState, fd: FormData): Promise<ReportState> {
  const reason = String(fd.get("reason") ?? "");
  if (!REASONS.includes(reason)) return { error: "Pick what's wrong." };
  if (fd.get("company")) return { ok: true };
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_listing", {
    p_property: propertyId,
    p_reason: reason,
    p_details: String(fd.get("details") ?? "").slice(0, 1000) || null,
    p_phone: String(fd.get("phone") ?? "").slice(0, 20) || null
  });
  return error ? { error: "Couldn't send the report. Please try again." } : { ok: true };
}

export type ReviewState = { ok?: boolean; error?: string };

/** A rating for an agency, from someone who has enquired with it. */
export async function submitReview(slug: string, _prev: ReviewState, fd: FormData): Promise<ReviewState> {
  const name = String(fd.get("name") ?? "").trim();
  const phone = String(fd.get("phone") ?? "").trim();
  const rating = Number(fd.get("rating"));
  if (fd.get("company")) return { ok: true };
  if (!name) return { error: "Please enter your name." };
  if (!(rating >= 1 && rating <= 5)) return { error: "Pick a rating." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_agency_review", {
    p_slug: slug,
    p_name: name,
    p_phone: phone,
    p_rating: rating,
    p_comment: String(fd.get("comment") ?? "").slice(0, 1000) || null
  });
  if (error) {
    if (error.message.includes("Only people")) return { error: "Use the mobile number you gave this agent when you enquired." };
    if (error.message.includes("phone")) return { error: "Please enter a valid mobile number." };
    return { error: "Couldn't save your review. Please try again." };
  }
  return { ok: true };
}

/** Listing cards for ids kept in the visitor's browser (shortlist, compare, recently viewed). */
export async function fetchPortalListings(ids: string[]) {
  const { listingsByIds } = await import("@/lib/portal");
  return listingsByIds(Array.isArray(ids) ? ids.map(String) : []);
}

/** How many listings match a saved search and were added after `since`. */
export async function countNewMatches(query: string, since: string) {
  const { parseFilters, searchListings } = await import("@/lib/portal");
  if (typeof query !== "string" || query.length > 1000 || Number.isNaN(Date.parse(since))) return 0;
  const params = Object.fromEntries(new URLSearchParams(query.replace(/^\?/, "")));
  const { total } = await searchListings({ ...parseFilters(params), page: 1 }, { since: new Date(since).toISOString(), limit: 1 });
  return total;
}

export type LocalityReviewState = { ok?: boolean; error?: string; signIn?: boolean };

export async function submitLocalityReview(city: string, locality: string, _prev: LocalityReviewState, fd: FormData): Promise<LocalityReviewState> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { signIn: true, error: "Sign in to review this area." };
  const score = (k: string) => {
    const v = Number(fd.get(k));
    return v >= 1 && v <= 5 ? v : null;
  };
  const name = String(fd.get("name") ?? "").trim();
  const rating = score("rating");
  if (!name) return { error: "Please enter your name." };
  if (!rating) return { error: "Pick an overall rating." };
  const { error } = await supabase.rpc("submit_locality_review", {
    p_city: city,
    p_locality: locality,
    p_name: name.slice(0, 80),
    p_rating: rating,
    p_connectivity: score("connectivity"),
    p_safety: score("safety"),
    p_amenities: score("amenities"),
    p_lives_here: fd.get("lives_here") === "on",
    p_comment: String(fd.get("comment") ?? "").slice(0, 1000) || null
  });
  if (error) return { error: "Couldn't save your review. Please try again." };
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/in", "layout");
  return { ok: true };
}

export type VisitBookingState = { ok?: boolean; error?: string; when?: string };

/** "Book a site visit" on a portal listing: a lead plus a scheduled visit for the agency (book_portal_visit). */
export async function bookPortalVisit(propertyId: string, _prev: VisitBookingState, fd: FormData): Promise<VisitBookingState> {
  const get = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v.trim() : "";
  };
  if (get("company")) return { ok: true };
  const name = get("name");
  const phone = get("phone");
  const day = get("day");
  const time = get("time");
  if (!name) return { error: "Please enter your name." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Please enter a 10-digit mobile number." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Pick a day and a time." };
  const when = new Date(`${day}T${time}:00+05:30`); // times are India time
  if (Number.isNaN(when.getTime())) return { error: "Pick a day and a time." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("book_portal_visit", {
    p_property_id: propertyId,
    p_name: name,
    p_phone: phone,
    p_when: when.toISOString(),
    p_message: get("message").slice(0, 1000) || null
  });
  if (error) {
    if (/later today|8 am|Sign in|no longer available|phone|name/i.test(error.message)) return { error: error.message };
    return { error: "Couldn't book. Please call or WhatsApp instead." };
  }
  return { ok: true, when: when.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) };
}
