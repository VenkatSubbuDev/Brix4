"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const emptyForm = { firstName: "", lastName: "", companyName: "", email: "", password: "", confirmPassword: "" };

export function RegisterForm({ disabled, initialEmail }: { disabled: boolean; initialEmail?: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ ...emptyForm, email: initialEmail ?? "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError("Enter your first and last name.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);

    // The database creates the profile, the agency (from company_name) and the owner membership on signup.
    const { data, error: signUpError } = await createClient().auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        data: {
          full_name: `${form.firstName.trim()} ${form.lastName.trim()}`,
          first_name: form.firstName.trim(),
          last_name: form.lastName.trim(),
          company_name: form.companyName.trim()
        }
      }
    });

    setLoading(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }

    // With email confirmation turned off in Supabase, the user is signed in straight away.
    if (data.session) {
      router.replace("/dashboard");
      router.refresh();
      return;
    }

    setSuccess("Account created. Check your email for a confirmation link.");
    setForm(emptyForm);
  };

  // Google sign-up creates the account and agency the same way; the agency name can be changed later in Settings.
  const handleGoogleSignUp = async () => {
    setLoading(true);
    setError(null);
    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/dashboard` }
    });
    if (oauthError) {
      setLoading(false);
      setError(oauthError.message);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-lg items-center px-4 py-10">
      <section className="surface-panel w-full p-6 sm:p-8">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Create your free account</h1>
        <p className="mt-1.5 text-sm text-[color:var(--muted-foreground)]">
          Takes two minutes. Add your first lead and listing today.
        </p>

        {disabled ? (
          <p className="mt-4 rounded-lg bg-[color:var(--accent-soft)] px-3 py-2 text-sm text-[color:var(--accent-strong)]">
            Supabase isn&apos;t set up yet. Add the keys from .env.example to .env.local and restart the server.
          </p>
        ) : null}

        <button
          type="button"
          onClick={handleGoogleSignUp}
          className="btn-secondary mt-6 w-full justify-center"
          disabled={loading || disabled}
        >
          Continue with Google
        </button>

        <div className="mt-5 flex items-center gap-3 text-xs text-[color:var(--muted-foreground)]">
          <span className="h-px flex-1 bg-[color:var(--border)]" />
          or sign up with email
          <span className="h-px flex-1 bg-[color:var(--border)]" />
        </div>

        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">First name</span>
            <input
              className="input-field"
              autoComplete="given-name"
              autoCapitalize="words"
              value={form.firstName}
              onChange={(event) => handleChange("firstName", event.target.value)}
              placeholder="First name"
              required
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Last name</span>
            <input
              className="input-field"
              autoComplete="family-name"
              autoCapitalize="words"
              value={form.lastName}
              onChange={(event) => handleChange("lastName", event.target.value)}
              placeholder="Last name"
              required
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Agency or firm name</span>
            <input
              className="input-field"
              autoComplete="organization"
              value={form.companyName}
              onChange={(event) => handleChange("companyName", event.target.value)}
              placeholder="Name buyers know you by"
              required
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Email</span>
            <input
              className="input-field"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(event) => handleChange("email", event.target.value)}
              inputMode="email"
              placeholder="name@example.com"
              required
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Password</span>
            <input
              className="input-field"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={form.password}
              onChange={(event) => handleChange("password", event.target.value)}
              placeholder="At least 8 characters"
              required
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Confirm password</span>
            <input
              className="input-field"
              type="password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(event) => handleChange("confirmPassword", event.target.value)}
              placeholder="Type it again"
              required
            />
          </label>

          {error ? <p className="sm:col-span-2 text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
          {success ? <p className="sm:col-span-2 text-sm text-emerald-600 dark:text-emerald-300">{success}</p> : null}

          <button type="submit" className="btn-primary justify-center sm:col-span-2" disabled={loading || disabled}>
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="mt-6 text-sm text-[color:var(--muted-foreground)]">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-[color:var(--brand)]">
            Log in
          </Link>
        </p>
      </section>
    </main>
  );
}
