import { isSupabaseConfigured } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

const errorMessages: Record<string, string> = {
  "link-expired": "That sign-in link has expired or was already used. Log in again.",
  "not-configured": "Supabase isn't set up yet. Add the keys from .env.example to .env.local and restart the server."
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { next, error } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  const notice = !isSupabaseConfigured ? errorMessages["not-configured"] : error ? errorMessages[error] : undefined;

  return <LoginForm next={safeNext} notice={notice} disabled={!isSupabaseConfigured} />;
}
