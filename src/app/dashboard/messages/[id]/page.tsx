import Link from "next/link";
import { notFound } from "next/navigation";
import { ChatThread } from "@/components/chat/chat-thread";
import { getConversation } from "@/lib/chat";
import { getSession } from "@/lib/session";

export default async function AgencyChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const chat = /^[0-9a-f-]{36}$/i.test(id) ? await getConversation(id) : null;
  if (!chat || chat.conversation.org_id !== session.org.orgId) notFound();
  const { conversation: c, messages } = chat;
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/messages" className="text-sm font-medium text-[color:var(--brand)]">
        ← Messages
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{c.buyer_name}</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">{c.title}</p>
        </div>
        {c.lead_id ? (
          <Link href={`/dashboard/leads/${c.lead_id}`} className="text-sm text-[color:var(--brand)] hover:underline">
            Open the lead
          </Link>
        ) : null}
      </div>
      <ChatThread conversationId={c.id} messages={messages} side="agency" otherName={c.buyer_name} />
    </div>
  );
}
