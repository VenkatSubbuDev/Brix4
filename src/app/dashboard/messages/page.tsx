import { ConversationList } from "@/components/chat/conversation-list";
import { orgConversations } from "@/lib/chat";
import { getSession } from "@/lib/session";

export default async function MessagesPage() {
  const session = await getSession();
  const chats = await orgConversations(session.org.orgId);
  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Messages</h1>
        <p className="text-sm text-[color:var(--muted-foreground)]">Buyers who message you from brix4.com. Each chat is linked to the buyer&apos;s lead.</p>
      </div>
      <ConversationList conversations={chats} side="agency" hrefBase="/dashboard/messages" empty="No messages yet. Signed-in buyers can message you from any of your listings on brix4.com." />
    </div>
  );
}
