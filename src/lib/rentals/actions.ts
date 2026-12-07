"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseIndianAmount } from "@/lib/format";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type RentalState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const money = (fd: FormData, key: string) => (str(fd, key) ? parseIndianAmount(str(fd, key)) : null);
const date = (fd: FormData, key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(str(fd, key)) ? str(fd, key) : null);

function fields(fd: FormData) {
  const tenant = str(fd, "tenant_name").slice(0, 120);
  const rent = money(fd, "monthly_rent");
  const start = date(fd, "start_date");
  const end = date(fd, "end_date");
  const status = str(fd, "status") || "active";
  const due = Number.parseInt(str(fd, "rent_due_day"), 10);
  if (!tenant) return { error: "Enter the tenant's name." };
  if (!rent) return { error: "Enter the monthly rent, like 45000." };
  if (!start || !end) return { error: "Enter the agreement start and end dates." };
  if (end <= start) return { error: "The end date must be after the start date." };
  if (!["active", "renewed", "ended"].includes(status)) return { error: "Pick a status." };
  const property = str(fd, "property_id");
  const lead = str(fd, "lead_id");
  return {
    rental: {
      tenant_name: tenant,
      tenant_phone: str(fd, "tenant_phone").slice(0, 20) || null,
      landlord_name: str(fd, "landlord_name").slice(0, 120) || null,
      landlord_phone: str(fd, "landlord_phone").slice(0, 20) || null,
      monthly_rent: rent,
      deposit: money(fd, "deposit"),
      maintenance: money(fd, "maintenance"),
      rent_due_day: Number.isInteger(due) && due >= 1 && due <= 31 ? due : null,
      start_date: start,
      end_date: end,
      commission_amount: money(fd, "commission_amount"),
      commission_received: fd.get("commission_received") === "on",
      status,
      notes: str(fd, "notes").slice(0, 2000) || null,
      property_id: UUID.test(property) ? property : null,
      lead_id: UUID.test(lead) ? lead : null
    }
  };
}

function revalidate(id?: string) {
  revalidatePath("/dashboard/rentals");
  if (id) revalidatePath(`/dashboard/rentals/${id}`);
}

export async function createRental(_prev: RentalState, fd: FormData): Promise<RentalState> {
  const session = await getSession();
  const parsed = fields(fd);
  if (!parsed.rental) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("rentals").insert({ ...parsed.rental, org_id: session.org.orgId }).select("id").single();
  if (error) return { error: error.message };
  // The flat is let: mark the listing rented.
  if (parsed.rental.property_id && parsed.rental.status === "active") {
    await supabase.from("properties").update({ status: "rented" }).eq("id", parsed.rental.property_id).eq("org_id", session.org.orgId);
  }
  revalidate();
  redirect(`/dashboard/rentals/${data.id}`);
}

export async function updateRental(id: string, _prev: RentalState, fd: FormData): Promise<RentalState> {
  if (!UUID.test(id)) return { error: "Rental not found." };
  const session = await getSession();
  const parsed = fields(fd);
  if (!parsed.rental) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("rentals").update(parsed.rental).eq("id", id).eq("org_id", session.org.orgId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Only the agent who added this rental, or an owner or manager, can edit it." };
  revalidate(id);
  return { ok: true, message: "Saved." };
}

/** Renew: the current agreement is marked renewed and a new one starts the day after it ends, same terms. */
export async function renewRental(id: string, fd: FormData) {
  if (!UUID.test(id)) return;
  const session = await getSession();
  const supabase = await createClient();
  const { data: r } = await supabase.from("rentals").select("*").eq("id", id).eq("org_id", session.org.orgId).maybeSingle();
  if (!r) return;
  const months = Math.min(Math.max(Number.parseInt(String(fd.get("months") ?? "11"), 10) || 11, 1), 60);
  const hike = Math.min(Math.max(Number.parseFloat(String(fd.get("hike") ?? "0")) || 0, 0), 100);
  const start = new Date(`${r.end_date}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + 1);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + months);
  end.setUTCDate(end.getUTCDate() - 1);
  const { data: next, error } = await supabase
    .from("rentals")
    .insert({
      org_id: session.org.orgId,
      property_id: r.property_id,
      lead_id: r.lead_id,
      tenant_name: r.tenant_name,
      tenant_phone: r.tenant_phone,
      landlord_name: r.landlord_name,
      landlord_phone: r.landlord_phone,
      monthly_rent: Math.round(Number(r.monthly_rent) * (1 + hike / 100)),
      deposit: r.deposit,
      maintenance: r.maintenance,
      rent_due_day: r.rent_due_day,
      start_date: start.toISOString().slice(0, 10),
      end_date: end.toISOString().slice(0, 10),
      status: "active",
      notes: `Renewed from the agreement ending ${r.end_date}.`
    })
    .select("id")
    .single();
  if (error || !next) return;
  await supabase.from("rentals").update({ status: "renewed" }).eq("id", id);
  revalidate(id);
  redirect(`/dashboard/rentals/${next.id}`);
}

export async function deleteRental(id: string) {
  if (!UUID.test(id)) return;
  const session = await getSession();
  const supabase = await createClient();
  await supabase.from("rentals").delete().eq("id", id).eq("org_id", session.org.orgId);
  revalidate();
  redirect("/dashboard/rentals");
}
