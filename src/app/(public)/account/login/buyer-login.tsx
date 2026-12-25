"use client";

import { useState } from "react";
import { MailCheck } from "lucide-react";
import { SignInDisclosure } from "@/components/portal/sign-in-gate";
import { appUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/client";

/** brix4.com buyer sign-in: a one-time email link or Google. No password, no agency is created. */
export function BuyerLogin({ next, notice, disabled }: { next: string; notice?: string; disabled: boolean }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const callback = () => `${window.location.origin}/account/callback?next=${encodeURIComponent(next)}`;

  const sendLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const { error: otpError } = await createClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callback(), data: { account_type: "buyer" } }
    });
    setLoading(false);
    if (otpError) setError(otpError.message.includes("rate") ? "Too many tries. Wait a minute and try again." : otpError.message);
    else setSent(true);
  };

  const google = async () => {
    setLoading(true);
    setError(null);
    const { error: oauthError } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback() } });
    if (oauthError) {
      setLoading(false);
      setError(oauthError.message);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md items-center px-4 py-10">
      <section className="surface-panel w-full p-6 sm:p-8">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Sign in to Brix4</h1>
        <p className="mt-1.5 text-sm text-[color:var(--muted-foreground)]">
          Open any property, contact owners and agents, and keep your saved homes and searches on every phone and computer.
        </p>
        {notice ? <p className="mt-4 rounded-lg bg-[color:var(--accent-soft)] px-3 py-2 text-sm text-[color:var(--accent-strong)]">{notice}</p> : null}

        {sent ? (
          <p className="mt-6 flex gap-2 rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
            <MailCheck className="h-5 w-5 shrink-0" /> We sent a sign-in link to {email}. Open it on this device to continue.
          </p>
        ) : (
          <form className="mt-6 space-y-3" onSubmit={sendLink}>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field"
              />
            </label>
            {error ? <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
            <button type="submit" className="btn-primary w-full justify-center" disabled={loading || disabled}>
              {loading ? "Sending…" : "Email me a sign-in link"}
            </button>
          </form>
        )}

        <button onClick={google} className="btn-secondary mt-3 w-full justify-center" disabled={loading || disabled}>
          Continue with Google
        </button>
        <div className="mt-6">
          <SignInDisclosure />
        </div>
        <p className="mt-4 text-xs text-[color:var(--muted-foreground)]">
          Are you a property agent?{" "}
          <a href={appUrl("/login")} className="font-medium text-[color:var(--brand)]">
            Agent sign-in
          </a>
        </p>
      </section>
    </main>
  );
}
