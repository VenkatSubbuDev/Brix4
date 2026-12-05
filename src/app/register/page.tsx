import { isSupabaseConfigured } from "@/lib/supabase/env";
import { RegisterForm } from "./register-form";

export default function RegisterPage() {
  return <RegisterForm disabled={!isSupabaseConfigured} />;
}
