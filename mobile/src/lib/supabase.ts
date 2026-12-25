import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

// EXPO_PUBLIC_* values are baked in at build time (mobile/.env locally, GitHub secrets in CI).
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = createClient(url || "http://localhost:54321", anonKey || "not-configured", {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Google sign-in comes back with a one-time code (see lib/auth.ts).
    flowType: "pkce"
  }
});

/**
 * For password reset emails only. The main client's email links work only inside this app; these open on the website.
 */
export const createResetClient = () =>
  createClient(url || "http://localhost:54321", anonKey || "not-configured", {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "brix4-reset" }
  });

// Only refresh the token while the app is in the foreground.
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
