import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

// Razorpay webhook: https://agent.brix4.com/api/razorpay/webhook (events payment.captured and order.paid).
// The database checks the signature with the webhook secret in Vault, so this route just passes the raw body on.

const MAX_BODY = 200_000;

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.json({ ok: false }, { status: 503 });
  const signature = request.headers.get("x-razorpay-signature");
  if (!signature) return NextResponse.json({ ok: false, error: "Missing signature" }, { status: 400 });
  const body = await request.text();
  if (body.length > MAX_BODY) return NextResponse.json({ ok: false }, { status: 413 });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, { cookies: { getAll: () => [], setAll: () => {} } });
  const { data, error } = await supabase.rpc("razorpay_webhook", { p_body: body, p_signature: signature });
  if (error) {
    if (error.code === "42501") return NextResponse.json({ ok: false, error: "Bad signature" }, { status: 401 });
    console.error("Razorpay webhook failed", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true, applied: data === true });
}
