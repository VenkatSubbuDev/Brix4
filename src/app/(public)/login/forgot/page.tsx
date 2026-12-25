import type { Metadata } from "next";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Forgot password | Brix4", robots: { index: false } };

export default function ForgotPasswordPage() {
  return <ForgotForm disabled={!isSupabaseConfigured} />;
}
