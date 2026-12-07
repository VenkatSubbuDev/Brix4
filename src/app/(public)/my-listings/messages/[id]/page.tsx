import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChatThread } from "@/components/chat/chat-thread";
import { PortalFooter } from "@/components/portal/portal-footer";
import { getConversation } from "@/lib/chat";
import { getOwnerAccount } from "@/lib/owner";

export const metadata: Metadata = { title: "Messages | Brix4", robots: { index: false } };

export default async function OwnerChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const account = await getOwnerAccount();
  if (!account) redirect(`/account/login?next=/my-listings/messages/${id}`);
  const chat = account.org && /^[0-9a-f-]{36}$/i.test(id) ? await getConversation(id) : null;
  if (!chat || chat.conversation.org_id !== account.org?.id) notFound();
  const { conversation: c, messages } = chat;
  return (
    <main>
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/my-listings" className="text-sm font-medium text-[color:var(--brand)]">
          ← My listings
        </Link>
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{c.buyer_name}</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">{c.title}</p>
        </div>
        <ChatThread conversationId={c.id} messages={messages} side="agency" otherName={c.buyer_name} />
      </div>
      <PortalFooter />
    </main>
  );
}
