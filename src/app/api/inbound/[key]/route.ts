import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { parseInbound } from "@/lib/inbound";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

// Lead import address: https://agent.brix4.com/api/inbound/<key>
// Portals' CRM push, Zapier / Make / Pabbly, or an email-to-webhook service POST leads here.
// The key is the agency's secret; the database function inbound_lead() checks it and creates the lead.

const KEY = /^[0-9a-f]{64}$/;
const MAX_BODY = 100_000;

type Ctx = { params: Promise<{ key: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  const { key } = await params;
  if (!KEY.test(key)) return NextResponse.json({ ok: false, error: "Unknown lead import address" }, { status: 404 });
  if (!isSupabaseConfigured) return NextResponse.json({ ok: false, error: "Not configured" }, { status: 503 });

  const body = (await request.text()).slice(0, MAX_BODY);
  const lead = parseInbound(body, request.headers.get("content-type") ?? "", request.nextUrl.searchParams.get("source"));
  if (!lead) return NextResponse.json({ ok: false, error: "No phone number found in the lead" }, { status: 422 });

  // No cookies: this runs as the anonymous role, like the website enquiry form.
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, { cookies: { getAll: () => [], setAll: () => {} } });
  const { data, error } = await supabase.rpc("inbound_lead", {
    p_key: key,
    p_name: lead.name,
    p_phone: lead.phone,
    p_email: lead.email,
    p_message: lead.message,
    p_source: lead.source
  });
  if (error) {
    if (error.code === "28000") return NextResponse.json({ ok: false, error: "Unknown lead import address" }, { status: 404 });
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, lead_id: data, source: lead.source });
}

// Some tools check the address with a GET before saving it.
export function GET() {
  return NextResponse.json({ ok: true, message: "Brix4 lead import address. POST leads here as JSON, a form, or email text." });
}
