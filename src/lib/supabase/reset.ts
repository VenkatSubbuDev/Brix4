import { createClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "./env";

/**
 * Client for password resets only. The normal client's email links open only in the browser that asked for them;
 * these carry the session in the address (after #), so the link also works on another phone or computer.
 * Nothing is stored in the browser.
 */
export const createResetClient = () =>
  createClient(supabaseUrl, supabaseAnonKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "brix4-reset" }
  });
