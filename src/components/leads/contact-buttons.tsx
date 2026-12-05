import { MessageCircle, Phone } from "lucide-react";
import { phoneDigits, whatsappUrl } from "@/lib/format";

type Props = {
  phone: string | null;
  name: string;
  sender?: { name: string; orgName: string };
  compact?: boolean; // icon-only, for table rows
};

/** One-tap call (tel:) and WhatsApp (wa.me with a greeting) buttons. Renders nothing without a phone. */
export function ContactButtons({ phone, name, sender, compact }: Props) {
  const digits = phoneDigits(phone);
  if (!digits) return null;

  const greeting = sender ? `Hi ${name.split(" ")[0]}, this is ${sender.name.split(" ")[0]} from ${sender.orgName}.` : undefined;
  const wa = whatsappUrl(phone, greeting)!;

  if (compact) {
    return (
      <div className="flex justify-end gap-1.5">
        <a href={`tel:+${digits}`} className="icon-btn" aria-label={`Call ${name}`} title="Call">
          <Phone className="h-4 w-4" />
        </a>
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="icon-btn text-emerald-600 dark:text-emerald-400"
          aria-label={`WhatsApp ${name}`}
          title="WhatsApp"
        >
          <MessageCircle className="h-4 w-4" />
        </a>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 gap-2">
      <a href={`tel:+${digits}`} className="btn-secondary px-3 py-1.5 text-sm">
        <Phone className="h-4 w-4" />
        Call
      </a>
      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-secondary px-3 py-1.5 text-sm">
        <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        WhatsApp
      </a>
    </div>
  );
}
