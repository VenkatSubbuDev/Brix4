"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";

// Public header. The dashboard has its own header in DashboardShell.
export function SiteHeader() {
  const pathname = usePathname();
  if (pathname.startsWith("/dashboard")) return null;

  return (
    <header className="border-b border-[color:var(--border)] bg-[color:var(--background)]">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--brand)] text-xs font-bold text-white">
            B4
          </span>
          <span className="font-heading text-lg font-semibold">Brix4</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm text-[color:var(--muted-foreground)] md:flex">
          <Link href="/#features" className="hover:text-[color:var(--foreground)]">
            Features
          </Link>
          <Link href="/#pricing" className="hover:text-[color:var(--foreground)]">
            Pricing
          </Link>
          <Link href="/explore" className="hover:text-[color:var(--foreground)]">
            Browse homes
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <Link href="/login" className="hidden text-sm font-medium sm:inline-flex">
            Log in
          </Link>
          <Link href="/register" className="btn-primary">
            Start free
          </Link>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
