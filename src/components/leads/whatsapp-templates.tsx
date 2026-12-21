"use client";

import { MessageCircle } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { formatINR, whatsappUrl } from "@/lib/format";
import { logInteraction } from "@/lib/leads/actions";
import { SHARE_TEMPLATES, describeListing, fillTemplate, lookingFor, type MessageTemplate } from "@/lib/templates";

type ShareListing = { id: string; title: string; price: number; listing_kind: "sale" | "rent"; locality: string | null; link: string | null };

type Props = {
  leadId: string;
  phone: string | null;
  leadName: string;
  agent: string;
  agency: string;
  property?: string | null;
  site?: string | null;
  templates: MessageTemplate[];
  requirement?: Parameters<typeof lookingFor>[0];
  listings?: ShareListing[];
};

/**
 * Pick a ready message (listing shares first, then the agency's saved ones), pick the listing, check the
 * text, and open WhatsApp with it filled in. Each send is logged on the lead's timeline with the listing.
 */
export function WhatsAppTemplates({ leadId, phone, leadName, agent, agency, property, site, templates, requirement, listings = [] }: Props) {
  const all = useMemo(() => [...(listings.length ? SHARE_TEMPLATES : []), ...templates], [listings.length, templates]);
  const [selected, setSelected] = useState(all[0]?.id ?? "");
  const [listingId, setListingId] = useState(listings[0]?.id ?? "");
  const template = all.find((t) => t.id === selected);
  const listing = listings.find((l) => l.id === listingId) ?? null;

  const fill = (body: string, l: ShareListing | null) =>
    fillTemplate(body, {
      name: leadName.split(" ")[0],
      agent: agent.split(" ")[0],
      agency,
      property: l?.title ?? property,
      site,
      looking_for: lookingFor(requirement),
      listing: l ? describeListing(l, formatINR) : null,
      link: l?.link ?? site
    });

  const [text, setText] = useState(() => (template ? fill(template.body, listing) : ""));
  const [logged, setLogged] = useState(false);
  const [, startTransition] = useTransition();

  const url = whatsappUrl(phone, text);
  if (!url) return null;

  return (
    <div className="space-y-2">
      <select
        value={selected}
        onChange={(e) => {
          setSelected(e.target.value);
          const t = all.find((x) => x.id === e.target.value);
          setText(t ? fill(t.body, listing) : "");
          setLogged(false);
        }}
        className="input-field py-1.5 text-sm"
        aria-label="Message template"
      >
        {all.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      {listings.length ? (
        <select
          value={listingId}
          onChange={(e) => {
            setListingId(e.target.value);
            const l = listings.find((x) => x.id === e.target.value) ?? null;
            if (template) setText(fill(template.body, l));
            setLogged(false);
          }}
          className="input-field py-1.5 text-sm"
          aria-label="Listing to share"
        >
          {listings.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title} · {formatINR(l.price)}
              {l.listing_kind === "rent" ? "/mo" : ""}
            </option>
          ))}
          <option value="">No listing</option>
        </select>
      ) : null}
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} className="input-field text-sm" aria-label="Message" />
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-primary w-full justify-center"
        onClick={() => {
          const fd = new FormData();
          fd.set("kind", "whatsapp");
          fd.set("note", `${listing ? `Shared ${listing.title}` : `Sent “${template?.name ?? "message"}”`}: ${text.slice(0, 300)}`);
          if (listing) fd.set("property_id", listing.id);
          fd.set("follow_up_preset", "none");
          startTransition(async () => {
            const res = await logInteraction(leadId, {}, fd);
            if (res.ok) setLogged(true);
          });
        }}
      >
        <MessageCircle className="h-4 w-4" />
        Open in WhatsApp
      </a>
      {logged ? <p className="text-xs text-emerald-700 dark:text-emerald-300">Added to the timeline.</p> : null}
    </div>
  );
}
