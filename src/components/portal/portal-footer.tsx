import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics";
import { appUrl } from "@/lib/site";

export function PortalFooter() {
  return (
    <footer className="border-t border-[color:var(--border)]">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-5 gap-y-2 px-4 py-6 text-xs text-[color:var(--muted-foreground)] sm:px-6 lg:px-8">
        <span>© {new Date().getFullYear()} Brix4</span>
        <Link href="/explore?kind=rent" className="hover:text-[color:var(--foreground)]">
          Rent
        </Link>
        <Link href="/explore?kind=sale" className="hover:text-[color:var(--foreground)]">
          Buy
        </Link>
        <Link href="/estimate" className="hover:text-[color:var(--foreground)]">
          What is my home worth?
        </Link>
        <a href={appUrl("/")} className="hover:text-[color:var(--foreground)]">
          For agents
        </a>
        <Link href="/privacy" className="hover:text-[color:var(--foreground)]">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-[color:var(--foreground)]">
          Terms
        </Link>
        <CookieSettingsButton />
      </div>
    </footer>
  );
}
