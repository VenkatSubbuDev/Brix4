import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardCheck, Bell, CalendarCheck, Home, MessageCircle, Users } from "lucide-react";
import { PortalFooter } from "@/components/portal/portal-footer";
import { formatDateTime } from "@/lib/format";
import { markAllReadPortal, openPortalNotification } from "@/lib/notification-actions";
import { listNotifications } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications | Brix4", robots: { index: false } };

const ICONS: Record<string, typeof Bell> = { enquiry: Users, visit_booked: CalendarCheck, message: MessageCircle, listing_check: ClipboardCheck, new_homes: Home };

export default async function PortalNotificationsPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/account/login?next=/account/notifications");
  const items = await listNotifications();
  const unread = items.some((n) => !n.read_at);

  return (
    <main>
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/account" className="text-sm font-medium text-[color:var(--brand)]">
          ← My account
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Notifications</h1>
          {unread ? (
            <form action={markAllReadPortal}>
              <button type="submit" className="btn-secondary text-sm">
                Mark all read
              </button>
            </form>
          ) : null}
        </div>
        {items.length === 0 ? (
          <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">Replies to your messages, and enquiries on your listings, show up here.</p>
        ) : (
          <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
            {items.map((n) => {
              const Icon = ICONS[n.kind] ?? Bell;
              return (
                <li key={n.id}>
                  <form action={openPortalNotification.bind(null, n.id)}>
                    <button type="submit" className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[color:var(--surface-muted)]">
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${n.read_at ? "text-[color:var(--muted-foreground)]" : "text-[color:var(--brand)]"}`} />
                      <span className="min-w-0 flex-1">
                        <span className={`block ${n.read_at ? "" : "font-semibold"}`}>{n.title}</span>
                        {n.body ? <span className="block truncate text-sm text-[color:var(--muted-foreground)]">{n.body}</span> : null}
                      </span>
                      <span className="shrink-0 text-xs text-[color:var(--muted-foreground)]">{formatDateTime(n.created_at)}</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <PortalFooter />
    </main>
  );
}
