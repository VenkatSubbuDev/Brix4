import Link from "next/link";
import type { Conversation } from "@/lib/chat";
import { unreadForAgency, unreadForBuyer } from "@/lib/chat";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Chats with an unread dot. Buyers see the agency's name; agencies see the buyer's. */
export function ConversationList({ conversations, side, hrefBase, empty }: { conversations: Conversation[]; side: "buyer" | "agency"; hrefBase: string; empty: string }) {
  if (!conversations.length) return <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">{empty}</p>;
  return (
    <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
      {conversations.map((c) => {
        const unread = side === "buyer" ? unreadForBuyer(c) : unreadForAgency(c);
        return (
          <li key={c.id}>
            <Link href={`${hrefBase}/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[color:var(--surface-muted)]">
              <div className="min-w-0">
                <p className={`truncate ${unread ? "font-semibold" : "font-medium"}`}>{side === "buyer" ? (c.organizations?.name ?? "Agent") : c.buyer_name}</p>
                <p className="truncate text-xs text-[color:var(--muted-foreground)]">{c.title}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs text-[color:var(--muted-foreground)]">
                {when(c.last_message_at)}
                {unread ? <span className="h-2 w-2 rounded-full bg-[color:var(--brand)]" aria-label="Unread" /> : null}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
