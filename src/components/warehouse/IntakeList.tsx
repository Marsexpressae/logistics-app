"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import WarehouseCard, { cardAction } from "@/components/warehouse/WarehouseCard";
import { Card } from "@/components/ui/form";
import type { Booking } from "@/lib/types";

/** Collected cargo waiting to be received into the warehouse. */
export default function IntakeList({ bookings, hasAny, canOperate }: { bookings: Booking[]; hasAny: boolean; canOperate: boolean }) {
  return (
    <Card id="awaiting-intake" className="border-0! bg-transparent! p-0!">
      {!bookings.length ? (
        <p className="text-sm text-slate-500">{hasAny ? "No bookings match your search." : "No collected bookings waiting."}</p>
      ) : (
        <ul className="space-y-3">
          {bookings.map((b) => {
            const href = canOperate ? `/warehouse-inventory/split/${b.id}` : undefined;
            return (
              <li key={b.id}>
                <WarehouseCard
                  invoice={b.invoice_no ?? b.code}
                  customer={b.sender_name}
                  phone={b.sender_phone}
                  whatsapp={b.sender_whatsapp}
                  href={href}
                  details={<><span className="block font-mono">{b.code}</span><span className="block">→ {b.receiver_name ?? "receiver not set"}</span></>}
                  action={href && (
                    // the card itself is the link; this is the same link drawn as a button
                    <Link href={href} tabIndex={-1} aria-hidden="true" className={`${cardAction} bg-brand-600 text-white`}>
                      Receive <ChevronRight className="h-5 w-5" />
                    </Link>
                  )}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
