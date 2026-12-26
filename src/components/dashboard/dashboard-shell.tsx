"use client";

import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/profile/avatar";
import {
  Building2,
  Landmark,
  CalendarCheck,
  ChartNoAxesColumn,
  Contact,
  Ellipsis,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ReceiptIndianRupee,
  Menu,
  Search,
  Settings2,
  CreditCard,
  Bell,
  MessageCircle,
  HandCoins,
  KeyRound,
  ShieldCheck,
  UserCog,
  Users,
  X
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { ROLE_LABELS } from "@/lib/leads/constants";
import { signOut, switchOrg } from "@/lib/session-actions";

const navigation = [
  { href: "/dashboard", label: "Today", icon: LayoutDashboard },
  { href: "/dashboard/leads", label: "Leads", icon: Users },
  { href: "/dashboard/properties", label: "Properties", icon: Building2 },
  { href: "/dashboard/projects", label: "New projects", icon: Landmark },
  { href: "/dashboard/visits", label: "Site visits", icon: CalendarCheck },
  { href: "/dashboard/messages", label: "Messages", icon: MessageCircle },
  { href: "/dashboard/deals", label: "Deals", icon: HandCoins },
  { href: "/dashboard/rentals", label: "Rentals", icon: KeyRound },
  { href: "/dashboard/owners", label: "Owners", icon: Contact },
  { href: "/dashboard/team", label: "Team", icon: UserCog, managers: true },
  { href: "/dashboard/ads", label: "Brix4 ads", icon: Megaphone, managers: true },
  { href: "/dashboard/campaigns", label: "Other ad spend", icon: ReceiptIndianRupee },
  { href: "/dashboard/analytics", label: "Reports", icon: ChartNoAxesColumn },
  { href: "/dashboard/billing", label: "Plan & billing", icon: CreditCard, managers: true },
  { href: "/dashboard/settings", label: "Settings", icon: Settings2 }
];

export type ShellUser = {
  name: string;
  avatarUrl?: string | null;
  orgId: string;
  orgName: string;
  role: string;
  memberships: { orgId: string; orgName: string; role: string }[];
  isPlatformAdmin?: boolean;
};

const adminLink = { href: "/dashboard/admin", label: "Admin", icon: ShieldCheck };

export function DashboardShell({ user, unread = 0, children }: { user: ShellUser; unread?: number; children: ReactNode }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const canManage = user.role === "owner" || user.role === "manager";
  const visible = navigation.filter((l) => !("managers" in l) || canManage);
  const links = user.isPlatformAdmin ? [...visible, adminLink] : visible;

  return (
    <div className="min-h-screen bg-[color:var(--background)]">
      <header className="sticky top-0 z-40 border-b border-[color:var(--border)] bg-[color:var(--background)]">
        <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsOpen((current) => !current)}
              className="icon-btn h-9 w-9 lg:hidden"
              aria-label="Toggle navigation"
            >
              {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <BrandMark />
              <span className="font-heading text-lg font-semibold text-[color:var(--foreground)]">Brix4</span>
            </Link>
          </div>

          <form action="/dashboard/leads" className="hidden flex-1 justify-center px-6 lg:flex">
            <label className="flex w-full max-w-xl items-center gap-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] px-3 py-2">
              <Search className="h-4 w-4 text-[color:var(--muted-foreground)]" />
              <input
                name="q"
                type="search"
                placeholder="Search leads by name or phone"
                className="w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none placeholder:text-[color:var(--muted-foreground)]"
              />
            </label>
          </form>

          <div className="flex items-center gap-3">
            <Link href="/dashboard/notifications" className="icon-btn relative h-9 w-9" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} title="Notifications">
              <Bell className="h-4 w-4" />
              {unread ? (
                <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-semibold leading-4 text-white">{unread > 99 ? "99+" : unread}</span>
              ) : null}
            </Link>
            <ThemeToggle />
            <Link href="/dashboard/settings#profile" aria-label="Your profile" title="Your profile">
              <Avatar name={user.name} url={user.avatarUrl} size={36} />
            </Link>
            <div className="hidden text-right lg:block">
              <p className="text-sm font-semibold leading-tight text-[color:var(--foreground)]">{user.name}</p>
              <p className="text-xs text-[color:var(--muted-foreground)]">
                {user.orgName} · {ROLE_LABELS[user.role] ?? user.role}
              </p>
            </div>
            <form action={signOut}>
              <button type="submit" className="icon-btn h-9 w-9" aria-label="Log out" title="Log out">
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1680px]">
        <aside
          className={`fixed inset-y-[3.5rem] left-0 z-30 flex w-[220px] flex-col border-r border-[color:var(--border)] bg-[color:var(--background)] px-3 py-4 transition-transform duration-200 lg:sticky lg:top-[3.5rem] lg:h-[calc(100vh-3.5rem)] lg:translate-x-0 ${isOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          <nav className="space-y-1">
            {links.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));

              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setIsOpen(false)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-strong)]"
                      : "text-[color:var(--muted-foreground)] hover:bg-[color:var(--surface-muted)] hover:text-[color:var(--foreground)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}
          </nav>

          {user.memberships.length > 1 ? (
            <form action={switchOrg} className="mt-auto border-t border-[color:var(--border)] pt-4">
              <label className="block text-xs font-medium text-[color:var(--muted-foreground)]" htmlFor="org-switch">
                Agency
              </label>
              <div className="mt-1.5 flex gap-2">
                <select id="org-switch" name="org_id" defaultValue={user.orgId} className="input-field py-1.5 text-sm">
                  {user.memberships.map((m) => (
                    <option key={m.orgId} value={m.orgId}>
                      {m.orgName}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-secondary px-2.5 py-1.5 text-sm">
                  Go
                </button>
              </div>
            </form>
          ) : null}
        </aside>

        {isOpen ? (
          <button
            type="button"
            className="fixed inset-0 top-[3.5rem] z-20 bg-slate-950/20 lg:hidden"
            onClick={() => setIsOpen(false)}
            aria-label="Close navigation overlay"
          />
        ) : null}

        <main className="min-w-0 w-full px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-6">{children}</main>
      </div>

      {/* Phones: bottom tab bar, like an app. "More" opens the side menu. */}
      <nav
        aria-label="Main"
        className="phone-tabbar fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[color:var(--border)] bg-[color:var(--background)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {navigation.slice(0, 3).map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`)) || (href !== "/dashboard" && pathname === href);
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setIsOpen(false)}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? "text-[color:var(--brand)]" : "text-[color:var(--muted-foreground)]"}`}
            >
              <Icon className="h-5 w-5" />
              {label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isOpen ? "text-[color:var(--brand)]" : "text-[color:var(--muted-foreground)]"}`}
        >
          <Ellipsis className="h-5 w-5" />
          More
        </button>
      </nav>
    </div>
  );
}
