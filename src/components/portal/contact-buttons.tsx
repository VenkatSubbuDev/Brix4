"use client";

import { useCallback, useState } from "react";
import { MessageCircle, Phone } from "lucide-react";
import { recordContact, type ContactTarget } from "@/lib/viewer-actions";
import { DetailsForm } from "./details-form";

/**
 * Call and WhatsApp for signed-in visitors. Each tap saves a lead for the agent. The call itself never waits for
 * that or fails with it. Without a name and number on the account, the first tap asks for them.
 */
export function ContactButtons({
  target,
  who,
  callDigits,
  whatsapp,
  name,
  phone
}: {
  target: ContactTarget;
  who: string;
  callDigits: string | null;
  whatsapp: string | null;
  name: string;
  phone: string;
}) {
  const [ready, setReady] = useState(!!name && !!phone);
  const [asking, setAsking] = useState(false);
  const saved = useCallback(() => {
    setReady(true);
    setAsking(false);
  }, []);
  if (!callDigits && !whatsapp) return null;

  const tap = (channel: "call" | "whatsapp") => (e: React.MouseEvent) => {
    if (!ready) {
      e.preventDefault();
      setAsking(true);
      return;
    }
    recordContact(target, channel).catch(() => {});
  };

  return (
    <div className="space-y-2">
      {asking ? (
        <div className="space-y-2 rounded-lg border border-[color:var(--border)] p-3">
          <p className="text-sm font-medium">Your name and number, so {who} knows who is calling</p>
          <DetailsForm name={name} phone={phone} onSaved={saved} submitLabel="Save and continue" />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {callDigits ? (
            <a href={`tel:+${callDigits}`} onClick={tap("call")} className="btn-secondary justify-center">
              <Phone className="h-4 w-4" /> Call
            </a>
          ) : null}
          {whatsapp ? (
            <a href={whatsapp} onClick={tap("whatsapp")} target="_blank" rel="noopener noreferrer" className="btn-primary justify-center">
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          ) : null}
        </div>
      )}
      <p className="text-xs text-[color:var(--muted-foreground)]">When you tap Call or WhatsApp, {who} gets your name and number.</p>
    </div>
  );
}
