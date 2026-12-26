import { ClipboardCheck, Bell, CalendarCheck, KeyRound, Megaphone, MessageCircle, UserPlus, Users } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { markAllRead, openNotification } from "@/lib/notification-actions";
import { listNotifications } from "@/lib/notifications";

const ICONS: Record<string, typeof Bell> = { enquiry: Users, visit_booked: CalendarCheck, lead_assigned: UserPlus, message: MessageCircle, listing_check: ClipboardCheck, rental_renewal: KeyRound, ad: Megaphone };

export default async function NotificationsPage() {
  const items = await listNotifications();
  const unread = items.some((n) => !n.read_at);
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Notifications</h1>
        {unread ? (
          <form action={markAllRead}>
            <button type="submit" className="btn-secondary text-sm">
              Mark all read
            </button>
          </form>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">New enquiries, booked visits, messages and rental renewals show up here.</p>
      ) : (
        <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
          {items.map((n) => {
            const Icon = ICONS[n.kind] ?? Bell;
            return (
              <li key={n.id}>
                <form action={openNotification.bind(null, n.id)}>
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
  );
}
