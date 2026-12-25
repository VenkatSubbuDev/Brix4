"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ next, notice, disabled }: { next: string; notice?: string; disabled: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const { error: signInError } = await createClient().auth.signInWithPassword({ email, password });

    if (signInError) {
      setLoading(false);
      setError(signInError.message);
      return;
    }

    router.replace(next);
    router.refresh();
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);

    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` }
    });

    if (oauthError) {
      setLoading(false);
      setError(oauthError.message);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md items-center px-4 py-10">
      <section className="surface-panel w-full p-6 sm:p-8">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Log in to Brix4</h1>
        <p className="mt-1.5 text-sm text-[color:var(--muted-foreground)]">See today&apos;s follow-ups and pick up where you left off.</p>

        {notice ? (
          <p className="mt-4 rounded-lg bg-[color:var(--accent-soft)] px-3 py-2 text-sm text-[color:var(--accent-strong)]">{notice}</p>
        ) : null}

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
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

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input-field"
            />
          </label>

          <p className="text-right text-sm">
            <Link href="/login/forgot" className="font-medium text-[color:var(--brand)]">
              Forgot password?
            </Link>
          </p>

          {error ? <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}

          <button type="submit" className="btn-primary w-full justify-center" disabled={loading || disabled}>
            {loading ? "Logging in..." : "Log in"}
          </button>
        </form>

        <button onClick={handleGoogleSignIn} className="btn-secondary mt-3 w-full justify-center" disabled={loading || disabled}>
          Continue with Google
        </button>

        <p className="mt-6 text-sm text-[color:var(--muted-foreground)]">
          New to Brix4?{" "}
          <Link href="/register" className="font-medium text-[color:var(--brand)]">
            Create a free account
          </Link>
        </p>
      </section>
    </main>
  );
}
