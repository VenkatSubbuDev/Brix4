import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isOpenBeforeLaunch, isSiteLaunched } from "@/lib/launch";
import { appUrl, isAgentHost, isPortalHost, portalUrl, slugFromHost } from "@/lib/site";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

// Paths that work the same on every host, including agent subdomains (ravi.brix4.com/dashboard).
const APP_PATHS = ["/dashboard", "/login", "/register", "/auth", "/join"];
// Portal pages. On agent.brix4.com they move to brix4.com, so search engines see each page on one address only.
const PORTAL_PATHS = ["/explore", "/in", "/property", "/project", "/projects", "/agency", "/post-property", "/estimate", "/my-listings", "/account", "/saved", "/compare", "/privacy", "/terms", "/app"];

/**
 * 1. brix4.com is the property portal. The broker app lives on agent.brix4.com, so app pages opened on
 *    brix4.com move there, and agent.brix4.com/ shows the broker landing page (/agents).
 * 2. Agency subdomains: ravi.brix4.com/ is served by /b/ravi (the agency's own site).
 * 3. Refreshes the Supabase session cookie and keeps signed-out users out of /dashboard.
 * 4. Until the launch button is pressed, every other public page shows "Coming soon".
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!isOpenBeforeLaunch(pathname) && !(await isSiteLaunched())) {
    const url = request.nextUrl.clone();
    url.pathname = "/coming-soon";
    url.search = "";
    return NextResponse.rewrite(url, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  const isAppPath = APP_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const host = request.headers.get("host");

  if (isPortalHost(host)) {
    if (isAppPath) return NextResponse.redirect(appUrl(pathname + search));
    // The broker landing page lives at agent.brix4.com/ only.
    if (pathname === "/agents") return NextResponse.redirect(appUrl("/" + search));
    // Old sign-in emails can land on the portal's home page with ?code=; finish signing in on the app.
    if (pathname === "/" && request.nextUrl.searchParams.has("code")) {
      return NextResponse.redirect(appUrl(`/auth/callback${search}`));
    }
  }
  if (isAgentHost(host) && PORTAL_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.redirect(portalUrl(pathname + search), 308);
  }
  if (isAgentHost(host) && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/agents";
    return NextResponse.rewrite(url);
  }

  const slug = slugFromHost(host);
  if (slug && !isAppPath) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? `/b/${slug}` : `/b/${slug}${pathname}`;
    return NextResponse.rewrite(url);
  }
  // brix4.com buyer accounts: keep a signed-in buyer's session fresh (only when they have a session cookie).
  const hasSession = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  const isPortalAccount = isPortalHost(host) && (pathname.startsWith("/account") || hasSession);
  if (!isAppPath && !isPortalAccount) return NextResponse.next();

  const isDashboard = pathname.startsWith("/dashboard");
  const isAuthPage = isAppPath && (pathname === "/login" || pathname === "/register");

  const redirectTo = (path: string, params: Record<string, string> = {}) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = new URLSearchParams(params).toString();
    return NextResponse.redirect(url);
  };

  if (!isSupabaseConfigured) {
    return isDashboard ? redirectTo("/login", { error: "not-configured" }) : NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      }
    }
  });

  // getClaims() verifies the token's signature (locally with the project's signing keys, else via Supabase Auth)
  // and refreshes an expired session. Don't trust getSession() on the server.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? claimsData.claims : null;

  if (isDashboard && !user) {
    return redirectTo("/login", { next: pathname + search });
  }
  if (isAuthPage && user) {
    return redirectTo("/dashboard");
  }

  return response;
}

export const config = {
  // Everything except Next's own files and static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml)$).*)"]
};
