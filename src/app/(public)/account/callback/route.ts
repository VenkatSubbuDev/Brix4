import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/viewer";

const ASKED = "brix4-details-asked";

// Buyer sign-in links and Google sign-in on brix4.com land here with ?code=, swapped for a session cookie.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const raw = searchParams.get("next");
  const next = raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/account";
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // First sign-in on this browser without a name or mobile number: ask once, then go on to `next`.
      const viewer = request.cookies.has(ASKED) ? null : await getViewer();
      if (viewer && !(viewer.name && viewer.phone)) {
        const res = NextResponse.redirect(`${origin}/account/details?next=${encodeURIComponent(next)}`);
        res.cookies.set(ASKED, "1", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
        return res;
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }
  return NextResponse.redirect(`${origin}/account/login?error=link-expired`);
}
