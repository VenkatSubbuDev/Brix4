import * as WebBrowser from "expo-web-browser";
import { supabase } from "./supabase";

// Supabase sends Google sign-in back to this address; it must be in Supabase's redirect allow list (brix4://**).
const REDIRECT = "brix4://auth-callback";

/** Google sign-in in an in-app browser tab. Returns an error message, or null when signed in or cancelled. */
export async function signInWithGoogle(): Promise<string | null> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: REDIRECT, skipBrowserRedirect: true }
  });
  if (error || !data.url) return error?.message ?? "Couldn't start Google sign-in.";

  const result = await WebBrowser.openAuthSessionAsync(data.url, REDIRECT);
  if (result.type !== "success") return null; // closed or cancelled

  const url = new URL(result.url);
  const code = url.searchParams.get("code");
  const failure = url.searchParams.get("error_description");
  if (failure) return failure;
  if (!code) return "Google sign-in didn't finish. Please try again.";
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  return exchangeError ? exchangeError.message : null;
}
