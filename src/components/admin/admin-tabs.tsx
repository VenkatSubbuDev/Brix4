"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/dashboard/admin", label: "Overview" },
  { href: "/dashboard/admin/agencies", label: "Agencies" },
  { href: "/dashboard/admin/users", label: "Users" },
  { href: "/dashboard/admin/listings", label: "Listings" },
  { href: "/dashboard/admin/moderation", label: "Reports and reviews" },
  { href: "/dashboard/admin/ads", label: "Ads" },
  { href: "/dashboard/admin/pricing", label: "Prices and plans" },
  { href: "/dashboard/admin/launch", label: "Launch" }
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-[color:var(--border)]" aria-label="Admin sections">
      {tabs.map((t) => {
        const active = t.href === "/dashboard/admin" ? pathname === t.href : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
              active
                ? "border-[color:var(--brand)] text-[color:var(--brand)]"
                : "border-transparent text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
