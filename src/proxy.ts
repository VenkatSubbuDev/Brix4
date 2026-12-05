import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

// Refreshes the Supabase session cookie on every request and keeps signed-out users out of /dashboard.
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isDashboard = pathname.startsWith("/dashboard");
  const isAuthPage = pathname === "/login" || pathname === "/register";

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

  // getUser() validates the token with Supabase; don't trust getSession() on the server.
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (isDashboard && !user) {
    return redirectTo("/login", { next: pathname + search });
  }
  if (isAuthPage && user) {
    return redirectTo("/dashboard");
  }

  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/register", "/auth/:path*"]
};
