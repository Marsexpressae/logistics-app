import { MessageCircle, Phone } from "lucide-react";
import { formatPhone, telLink, whatsappLink, whatsappNumber } from "@/lib/phone";

type ContactButtonsProps = {
  phone: string | null;
  whatsapp?: string | null; // only set when it is a different number
  name?: string;
  compact?: boolean;
  icons?: boolean; // round icon-only buttons, for the side of a list card
  className?: string;
};

/** Two big tap targets: Call, and WhatsApp (using the WhatsApp number when there is a separate one). */
export default function ContactButtons({ phone, whatsapp, name, compact, icons, className = "" }: ContactButtonsProps) {
  const wa = whatsappNumber(phone, whatsapp);
  if (!phone && !wa) return null;

  const base = `inline-flex items-center justify-center gap-2 text-sm font-medium touch-manipulation ${
    icons ? "h-11 w-11 shrink-0 rounded-full" : compact ? "min-h-11 rounded-md px-3" : "min-h-12 flex-1 rounded-md px-4"
  }`;
  const icon = icons ? "h-5 w-5" : "h-4 w-4";
  const who = name ? ` ${name}` : "";

  return (
    <div className={`flex gap-2 ${icons ? "shrink-0 flex-col sm:flex-row" : ""} ${className}`}>
      {phone && (
        <a
          href={telLink(phone)}
          aria-label={`Call${who} on ${formatPhone(phone)}`}
          className={`${base} border border-slate-300 bg-white text-slate-800 active:bg-slate-100`}
        >
          <Phone className={icon} aria-hidden="true" /> {!icons && "Call"}
        </a>
      )}
      {wa && (
        <a
          href={whatsappLink(wa)}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp${who} on ${formatPhone(wa)}`}
          className={`${base} bg-green-700 text-white active:bg-green-800`}
        >
          <MessageCircle className={icon} aria-hidden="true" /> {!icons && "WhatsApp"}
        </a>
      )}
    </div>
  );
}
