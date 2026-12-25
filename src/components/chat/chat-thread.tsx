"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { markRead, sendMessage, startChat, type ChatState } from "@/lib/chat-actions";
import type { Message } from "@/lib/chat";

const time = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Messages plus a reply box. `side` is who is looking: their own messages sit on the right. Refreshes every 15 s. */
export function ChatThread({ conversationId, messages, side, otherName }: { conversationId: string; messages: Message[]; side: "buyer" | "agency"; otherName: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ChatState, FormData>(sendMessage.bind(null, conversationId), {});
  const formRef = useRef<HTMLFormElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const count = messages.length;

  useEffect(() => {
    void markRead(conversationId);
    endRef.current?.scrollIntoView({ block: "end" });
  }, [conversationId, count]);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 15000);
    return () => clearInterval(t);
  }, [router]);

  return (
    <div className="surface-panel flex flex-col gap-3 p-0">
      <ol className="max-h-[60vh] space-y-2 overflow-y-auto p-4">
        {messages.map((m) => {
          const mine = (side === "buyer") === m.from_buyer;
          return (
            <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-[color:var(--brand)] text-white" : "bg-[color:var(--surface-muted)]"}`}>
                {!mine ? <p className="text-xs font-semibold">{otherName}</p> : null}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={`mt-0.5 text-[10px] ${mine ? "text-white/75" : "text-[color:var(--muted-foreground)]"}`}>{time(m.created_at)}</p>
              </div>
            </li>
          );
        })}
        <div ref={endRef} />
      </ol>
      <form ref={formRef} action={action} className="flex items-end gap-2 border-t border-[color:var(--border)] p-3">
        <textarea name="body" required rows={2} maxLength={2000} placeholder="Write a message" aria-label="Message" className="input-field flex-1" />
        <button type="submit" disabled={pending} className="btn-primary" aria-label="Send">
          <Send className="h-4 w-4" />
        </button>
      </form>
      {state.error ? <p className="px-3 pb-3 text-sm text-rose-600">{state.error}</p> : null}
    </div>
  );
}

/** First message about a listing (signed-in buyers). */
export function StartChatForm({ propertyId, defaultName, defaultPhone }: { propertyId: string; defaultName?: string; defaultPhone?: string }) {
  const [state, action, pending] = useActionState<ChatState, FormData>(startChat.bind(null, propertyId), {});
  return (
    <form action={action} className="space-y-2.5">
      <input name="name" required defaultValue={defaultName} placeholder="Your name" aria-label="Your name" className="input-field" autoComplete="name" />
      <input name="phone" required type="tel" inputMode="tel" defaultValue={defaultPhone} placeholder="Mobile number" aria-label="Mobile number" className="input-field" autoComplete="tel" />
      <textarea name="body" required rows={2} placeholder="Ask about the price, parking, visiting…" aria-label="Message" className="input-field" />
      {state.error ? <p className="text-sm text-rose-600">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="btn-secondary w-full justify-center">
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
