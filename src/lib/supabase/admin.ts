import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";

/**
 * Service-role client: bypasses row-level security. Server-only, never import from client code.
 * Use only for things a user can't do themselves (billing, invites).
 */
export function createAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to use the admin client.");
  }
  return createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
}
