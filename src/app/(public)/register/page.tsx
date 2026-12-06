import { isSupabaseConfigured } from "@/lib/supabase/env";
import { RegisterForm } from "./register-form";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  // Invite links send people here with their invited email filled in.
  const { email } = await searchParams;
  return <RegisterForm disabled={!isSupabaseConfigured} initialEmail={email?.slice(0, 200)} />;
}
