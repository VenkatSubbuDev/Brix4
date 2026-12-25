import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readMessages, readServiceAccount, secretMatches, sendPushes } from "@/lib/push";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

// Called by the database for each new notification (send_phone_notifications). Off until PUSH_SECRET and
// FIREBASE_SERVICE_ACCOUNT are set on Vercel.

export async function POST(request: NextRequest) {
  const secret = process.env.PUSH_SECRET;
  const account = readServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!secret || !account) return NextResponse.json({ ok: false }, { status: 503 });
  if (!secretMatches(request.headers.get("authorization"), secret)) return NextResponse.json({ ok: false }, { status: 401 });
  const messages = readMessages(await request.json().catch(() => null));
  if (!messages.length) return NextResponse.json({ ok: true, sent: 0 });
  try {
    const { sent, gone } = await sendPushes(account, messages);
    if (gone.length) {
      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, { cookies: { getAll: () => [], setAll: () => {} } });
      const { error } = await supabase.rpc("forget_push_tokens", { p_secret: secret, p_tokens: gone });
      if (error) console.error("Couldn't forget old phones", error.message);
    }
    return NextResponse.json({ ok: true, sent });
  } catch (e) {
    console.error("Phone notifications failed", (e as Error).message);
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
