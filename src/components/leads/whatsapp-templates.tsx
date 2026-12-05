"use client";

import { MessageCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { whatsappUrl } from "@/lib/format";
import { logInteraction } from "@/lib/leads/actions";
import { fillTemplate, type MessageTemplate } from "@/lib/templates";

type Props = {
  leadId: string;
  phone: string | null;
  leadName: string;
  agent: string;
  agency: string;
  property?: string | null;
  site?: string | null;
  templates: MessageTemplate[];
};

/**
 * Pick a saved message, check it, and open WhatsApp with it filled in.
 * Sending is logged on the lead's timeline automatically.
 */
export function WhatsAppTemplates({ leadId, phone, leadName, agent, agency, property, site, templates }: Props) {
  const [selected, setSelected] = useState(templates[0]?.id ?? "");
  const template = templates.find((t) => t.id === selected);
  const [text, setText] = useState(() => (template ? fill(template.body) : ""));
  const [logged, setLogged] = useState(false);
  const [, startTransition] = useTransition();

  function fill(body: string) {
    return fillTemplate(body, { name: leadName.split(" ")[0], agent: agent.split(" ")[0], agency, property, site });
  }

  const url = whatsappUrl(phone, text);
  if (!url) return null;

  return (
    <div className="space-y-2">
      <select
        value={selected}
        onChange={(e) => {
          setSelected(e.target.value);
          const t = templates.find((x) => x.id === e.target.value);
          setText(t ? fill(t.body) : "");
          setLogged(false);
        }}
        className="input-field py-1.5 text-sm"
        aria-label="Message template"
      >
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="input-field text-sm" aria-label="Message" />
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-primary w-full justify-center"
        onClick={() => {
          const fd = new FormData();
          fd.set("kind", "whatsapp");
          fd.set("note", `Sent “${template?.name ?? "message"}”: ${text.slice(0, 300)}`);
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
