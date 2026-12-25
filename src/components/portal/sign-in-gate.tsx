import Link from "next/link";
import { LogIn } from "lucide-react";

/** What signing in saves. Keep in step with the privacy page (section "When you look for a home on Brix4"). */
export function SignInDisclosure() {
  return (
    <p className="text-xs leading-5 text-[color:var(--muted-foreground)]">
      Brix4 saves your account details and the properties you open, for your own account. Agents don&apos;t see what you view. An
      owner or agent gets your name and number only when you contact them.{" "}
      <Link href="/privacy#home-seekers" className="font-medium text-[color:var(--brand)]">
        Privacy policy
      </Link>
    </p>
  );
}

/** Shown to signed-out visitors, and to Google, in place of the details. After sign-in they return to `next`. */
export function SignInGate({ next, title, text }: { next: string; title: string; text: string }) {
  return (
    <section className="surface-panel space-y-3">
      <h2 className="font-heading text-lg font-semibold">{title}</h2>
      <p className="text-sm">{text}</p>
      <a href={`/account/login?next=${encodeURIComponent(next)}`} className="btn-primary w-full justify-center">
        <LogIn className="h-4 w-4" /> Sign in to continue
      </a>
      <p className="text-xs text-[color:var(--muted-foreground)]">Free. Use Google or an email link, no password needed.</p>
      <SignInDisclosure />
    </section>
  );
}
