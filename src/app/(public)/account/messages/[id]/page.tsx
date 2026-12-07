import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChatThread } from "@/components/chat/chat-thread";
import { PortalFooter } from "@/components/portal/portal-footer";
import { getConversation } from "@/lib/chat";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Messages | Brix4", robots: { index: false } };

export default async function BuyerChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect(`/account/login?next=/account/messages/${id}`);
  const chat = /^[0-9a-f-]{36}$/i.test(id) ? await getConversation(id) : null;
  if (!chat || chat.conversation.buyer_id !== data.claims.sub) notFound();
  const { conversation: c, messages } = chat;
  const agency = c.organizations?.name ?? "Agent";
  return (
    <main>
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/account" className="text-sm font-medium text-[color:var(--brand)]">
          ← My account
        </Link>
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{agency}</h1>
          {c.property_id ? (
            <Link href={`/property/${c.property_id}`} className="text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--brand)]">
              {c.title}
            </Link>
          ) : (
            <p className="text-sm text-[color:var(--muted-foreground)]">{c.title}</p>
          )}
        </div>
        <ChatThread conversationId={c.id} messages={messages} side="buyer" otherName={agency} />
        <p className="text-xs text-[color:var(--muted-foreground)]">We email you when they reply. Never pay a token before you&apos;ve seen the property.</p>
      </div>
      <PortalFooter />
    </main>
  );
}
