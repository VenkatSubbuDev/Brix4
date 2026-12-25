"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { AccountLink } from "@/components/portal/account-sync";
import { SavedLink } from "@/components/portal/save-buttons";
import { ThemeToggle } from "@/components/theme-toggle";
import { appUrl, portalUrl } from "@/lib/site";

const AGENT_PAGES = ["/agents", "/login", "/register", "/join"];

/**
 * Public header. On the portal (brix4.com) it links to buying and renting; on the broker side
 * (agent.brix4.com, sign-in pages) to features and sign-up. The dashboard has its own header.
 */
export function SiteHeader({ onAgentHost }: { onAgentHost: boolean }) {
  const pathname = usePathname();
  if (pathname.startsWith("/dashboard")) return null;
  const agentSide = onAgentHost || AGENT_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  // Relative links on the agent host; absolute ones when the same page is opened on the portal.
  const app = (path: string) => (onAgentHost ? path : appUrl(path));
  const portal = (path: string) => (onAgentHost ? portalUrl(path) : path);

  return (
    <header className="border-b border-[color:var(--border)] bg-[color:var(--background)]">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 py-3 sm:px-6 lg:px-8">
        <a href={agentSide ? app("/") : "/"} className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-heading text-lg font-semibold">
            Brix4{agentSide ? <span className="ml-1.5 text-sm font-medium text-[color:var(--muted-foreground)]">for agents</span> : null}
          </span>
        </a>

        {agentSide ? (
          <>
            <nav className="hidden items-center gap-6 text-sm text-[color:var(--muted-foreground)] md:flex">
              <a href={app("/#features")} className="hover:text-[color:var(--foreground)]">
                Features
              </a>
              <a href={app("/#pricing")} className="hover:text-[color:var(--foreground)]">
                Pricing
              </a>
              <a href={portal("/explore")} className="hover:text-[color:var(--foreground)]">
                Browse homes
              </a>
            </nav>
            <div className="flex items-center gap-3">
              <a href={app("/login")} className="hidden text-sm font-medium sm:inline-flex">
                Log in
              </a>
              <a href={app("/register")} className="btn-primary">
                Start free
              </a>
              <ThemeToggle />
            </div>
          </>
        ) : (
          <>
            <nav className="hidden items-center gap-6 text-sm text-[color:var(--muted-foreground)] md:flex">
              <Link href="/explore?kind=rent" className="hover:text-[color:var(--foreground)]">
                Rent
              </Link>
              <Link href="/explore?kind=sale" className="hover:text-[color:var(--foreground)]">
                Buy
              </Link>
              <Link href="/explore?type=commercial_office" className="hover:text-[color:var(--foreground)]">
                Commercial
              </Link>
              <Link href="/explore?type=plot" className="hover:text-[color:var(--foreground)]">
                Plots
              </Link>
              <Link href="/projects" className="hover:text-[color:var(--foreground)]">
                New projects
              </Link>
            </nav>
            <div className="flex items-center gap-2 sm:gap-3">
              <SavedLink />
              <AccountLink />
              <a href={app("/")} className="hidden text-sm font-medium lg:inline-flex">
                For agents
              </a>
              <a href={portal("/post-property")} aria-label="Post property, free" className="btn-primary whitespace-nowrap max-sm:px-3">
                <span>
                  Post<span className="max-sm:hidden"> property</span>
                </span>{" "}
                <span className="rounded bg-white/20 px-1 text-[10px] font-semibold uppercase">Free</span>
              </a>
              <ThemeToggle />
            </div>
          </>
        )}
      </div>
    </header>
  );
}
