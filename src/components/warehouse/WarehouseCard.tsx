"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import ContactButtons from "@/components/contact/ContactButtons";

/** The look of a card's main button (Receive, Labels, Form). */
export const cardAction = "flex min-h-11 w-full items-center justify-center gap-1 rounded-md border border-brand-600 px-3 text-base font-semibold";

type WarehouseCardProps = {
  invoice: string;
  customer: string;
  phone?: string | null;
  whatsapp?: string | null;
  details: ReactNode;
  href?: string; // the whole card opens this page
  open?: boolean; // or it opens and closes what is under it
  onToggle?: () => void;
  lead?: ReactNode; // the tick box column; leave undefined for no column
  action?: ReactNode;
  children?: ReactNode; // shown under the card
};

/** The one card of the warehouse, on every tab: who on the left, what in the middle, then the main button, Call and WhatsApp. */
export default function WarehouseCard({ invoice, customer, phone, whatsapp, details, href, open, onToggle, lead, action, children }: WarehouseCardProps) {
  const Chevron = open ? ChevronDown : ChevronRight;
  const box = "grid min-h-20 w-full min-w-0 content-center items-center gap-1 rounded-lg p-3 text-left md:flex-1 md:grid-cols-2 md:gap-3";
  const body = (
    <>
      <span className="block min-w-0">
        <span className="flex items-center gap-1 font-mono text-lg font-semibold text-brand-700">
          {onToggle && <Chevron className="h-5 w-5 shrink-0" aria-hidden="true" />}
          {invoice}
        </span>
        <span className="block text-base text-slate-800">{customer}</span>
      </span>
      <span className="block min-w-0 text-base text-slate-700 md:text-sm">{details}</span>
    </>
  );

  return (
    <div className="rounded-lg border border-slate-300 bg-white">
      <div className="flex items-stretch">
        {lead !== undefined && <div className="flex w-14 shrink-0">{lead}</div>}
        <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center">
          {onToggle ? (
            <button type="button" aria-expanded={open} onClick={onToggle} className={box}>{body}</button>
          ) : href ? (
            <Link href={href} className={`${box} active:bg-slate-50`}>{body}</Link>
          ) : (
            <div className={box}>{body}</div>
          )}
          {/* on wide screens the space is kept even without a button, so Call and WhatsApp line up down the list */}
          <div className={`shrink-0 px-3 md:w-32 md:px-0 ${action ? "pb-3 md:pb-0" : "hidden md:block"}`}>{action}</div>
        </div>
        <div className="flex shrink-0 items-center justify-end py-2 pr-3 pl-2 sm:w-32">
          <ContactButtons icons phone={phone ?? null} whatsapp={whatsapp} name={customer} />
        </div>
      </div>
      {children}
    </div>
  );
}
