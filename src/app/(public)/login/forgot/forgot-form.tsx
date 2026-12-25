"use client";

import Link from "next/link";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { createResetClient } from "@/lib/supabase/reset";

export function ForgotForm({ disabled }: { disabled: boolean }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const { error: resetError } = await createResetClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login/new-password`
    });
    setLoading(false);
    if (resetError) setError(resetError.status === 429 ? "Too many tries. Wait a minute and try again." : resetError.message);
    else setSent(true);
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md items-center px-4 py-10">
      <section className="surface-panel w-full p-6 sm:p-8">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Forgot your password?</h1>
        <p className="mt-1.5 text-sm text-[color:var(--muted-foreground)]">Enter your email and we&apos;ll send you a link to set a new one.</p>

        {sent ? (
          // Same message whether or not the account exists, so nobody can use this to find out who has one.
          <p role="status" className="mt-6 flex gap-2 rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
            <MailCheck className="h-5 w-5 shrink-0" /> If {email.trim()} has a Brix4 account, a link is on its way. Check your spam folder too.
          </p>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={sendLink}>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="input-field"
              />
            </label>
            {error ? <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
            <button type="submit" className="btn-primary w-full justify-center" disabled={loading || disabled}>
              {loading ? "Sending..." : "Email me a link"}
            </button>
          </form>
        )}

        <p className="mt-6 text-sm">
          <Link href="/login" className="font-medium text-[color:var(--brand)]">
            Back to log in
          </Link>
        </p>
      </section>
    </main>
  );
}
