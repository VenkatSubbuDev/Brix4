import type { Metadata } from "next";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { BuyerLogin } from "./buyer-login";

export const metadata: Metadata = { title: "Sign in | Brix4", robots: { index: false } };

export default async function BuyerLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { next, error } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";
  const notice = error === "link-expired" ? "That sign-in link has expired or was already used. Try again." : undefined;
  return <BuyerLogin next={safeNext} notice={notice} disabled={!isSupabaseConfigured} />;
}
