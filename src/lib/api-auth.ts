import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Signed in on the website (cookies) or in the app (Authorization: Bearer <access token>). */
export async function isSignedIn(request: NextRequest) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const { data } = await (await createClient()).auth.getClaims(token);
  return !!data?.claims?.sub;
}

export const numberParam = (request: NextRequest, name: string) => {
  const v = request.nextUrl.searchParams.get(name);
  return v && Number.isFinite(Number(v)) ? Number(v) : null;
};
