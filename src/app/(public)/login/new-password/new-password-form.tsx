"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { createResetClient } from "@/lib/supabase/reset";

const watchHash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

export function NewPasswordForm({ fromApp }: { fromApp: boolean }) {
  const router = useRouter();
  // The reset link's one-time session comes after the #, which browsers never send to the server. null = still loading.
  const hash = useSyncExternalStore(watchHash, () => window.location.hash, () => null);
  const reset = useRef<ReturnType<typeof createResetClient> | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [done, setDone] = useState(false);

  const params = new URLSearchParams(hash?.slice(1));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password !== confirm) return setError("Passwords do not match.");
    setLoading(true);
    setError(null);

    if (!reset.current) {
      const client = createResetClient();
      const { error: linkError } = await client.auth.setSession({ access_token: accessToken ?? "", refresh_token: refreshToken ?? "" });
      if (linkError) {
        setLoading(false);
        // No status or 0 means the network failed, not the link.
        if (linkError.status) setExpired(true);
        else setError("Couldn't reach Brix4. Check your connection and try again.");
        return;
      }
      reset.current = client;
    }

    const { data, error: saveError } = await reset.current.auth.updateUser({ password });
    if (saveError) {
      setLoading(false);
      setError(saveError.code === "same_password" ? "That's your current password. Choose a different one." : saveError.message);
      return;
    }

    // Sign out everywhere, in case someone else had the old password. This also ends the link's own session.
    const { error: signOutError } = await reset.current.auth.signOut({ scope: "global" });
    if (signOutError) console.error("Couldn't sign out other devices", signOutError.message);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    if (!fromApp && data.user.email) {
      const { error: signInError } = await createClient().auth.signInWithPassword({ email: data.user.email, password });
      if (!signInError) {
        router.replace("/dashboard");
        router.refresh();
        return;
      }
    }
    setLoading(false);
    setDone(true);
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md items-center px-4 py-10">
      <section className="surface-panel w-full p-6 sm:p-8">
        {done ? (
          <>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">Password changed</h1>
            <p role="status" className="mt-1.5 text-sm text-[color:var(--muted-foreground)]">
              {fromApp ? "Go back to the Brix4 app and log in with your new password." : "Log in with your new password."}
            </p>
            {fromApp ? null : (
              <Link href="/login" className="btn-primary mt-6 w-full justify-center">
                Log in
              </Link>
            )}
          </>
        ) : hash !== null && !loading && (expired || !accessToken || !refreshToken) ? (
          <>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">This link doesn&apos;t work any more</h1>
            <p className="mt-1.5 text-sm text-[color:var(--muted-foreground)]">
              {fromApp
                ? "Reset links work once and expire soon. Go back to the Brix4 app and tap Forgot password again."
                : "Reset links work once and expire soon. Ask for a new one."}
            </p>
            {fromApp ? null : (
              <Link href="/login/forgot" className="btn-primary mt-6 w-full justify-center">
                Send a new link
              </Link>
            )}
          </>
        ) : (
          <>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">Set a new password</h1>
            <p className="mt-1.5 text-sm text-[color:var(--muted-foreground)]">This also signs you out on your other devices.</p>
            <form className="mt-6 space-y-4" onSubmit={save}>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">New password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  className="input-field"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">Confirm new password</span>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  className="input-field"
                />
              </label>
              {error ? <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
              <button type="submit" className="btn-primary w-full justify-center" disabled={loading || hash === null}>
                {loading ? "Saving..." : "Save new password"}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
