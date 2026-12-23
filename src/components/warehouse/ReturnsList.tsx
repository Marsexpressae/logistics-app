"use client";

import Link from "next/link";
import { AlertTriangle, ChevronRight, Paperclip } from "lucide-react";
import WarehouseCard, { cardAction } from "@/components/warehouse/WarehouseCard";
import { StatusBadge } from "@/components/ui/form";
import { formatDay, kg } from "@/lib/format";
import { returnStage } from "@/lib/return-requests";
import type { ReturnForm } from "@/lib/types";

/** The returns, one group per invoice (booking), newest first, with its returns inside. */
export default function ReturnsList({ list, hasAny, empty, canOperate, openReturns, setOpenReturns }: {
  list: ReturnForm[];
  hasAny: boolean;
  empty: string; // what to say when nothing is in this list
  canOperate: boolean;
  openReturns: string[];
  setOpenReturns: (v: string[]) => void;
}) {
  const returnGroups = (list: ReturnForm[]) => {
    const byBooking = new Map<string, { bookingId: string; invoice: string; code: string; customer: string; phone: string | null; whatsapp: string | null; returns: ReturnForm[] }>();
    for (const x of list) {
      const g = byBooking.get(x.booking_id) ?? {
        bookingId: x.booking_id,
        invoice: x.booking?.invoice_no ?? x.booking?.code ?? "",
        code: x.booking?.code ?? "",
        customer: x.booking?.sender_name ?? "",
        phone: x.booking?.sender_phone ?? null,
        whatsapp: x.booking?.sender_whatsapp ?? null,
        returns: [],
      };
      g.returns.push(x);
      byBooking.set(x.booking_id, g);
    }
    return [...byBooking.values()].sort((a, b) => b.invoice.localeCompare(a.invoice, undefined, { numeric: true }));
  };

  return (
    <>
      {!list.length ? (
        <p className="text-sm text-slate-500">
          {hasAny ? "No returns match your search." : empty}
        </p>
      ) : (
        <ul className="space-y-3 text-sm">
          {returnGroups(list).map((g) => {
            const isOpen = openReturns.includes(g.bookingId);
            const statuses = [...new Set(g.returns.map((x) => x.status))];
            const packages = g.returns.reduce((s, x) => s + (x.parcels?.length ?? 0), 0);
            // one return: its button and status are on the card, so the box under it does not repeat them
            const single = g.returns.length === 1;
            return (
              <li key={g.bookingId}>
                <WarehouseCard
                  invoice={g.invoice}
                  customer={g.customer}
                  phone={g.phone}
                  whatsapp={g.whatsapp}
                  open={isOpen}
                  onToggle={() => setOpenReturns(isOpen ? openReturns.filter((x) => x !== g.bookingId) : [...openReturns, g.bookingId])}
                  details={
                    <>
                      <span className="block">
                        <span className="font-mono">{g.code}</span> · {g.returns.length} {g.returns.length === 1 ? "return" : "returns"}, {packages}{" "}
                        {packages === 1 ? "package" : "packages"}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {statuses.map((s) => (
                          <StatusBadge large key={s} status={returnStage(s)} />
                        ))}
                      </span>
                    </>
                  }
                  // one return: the button goes straight to it. More than one: open the card and choose.
                  action={canOperate && single && (
                    <Link href={`/warehouse-inventory/returns/${g.returns[0].id}`} className={`${cardAction} text-brand-700`}>
                      {g.returns[0].status === "open" ? "Form" : "View"}
                    </Link>
                  )}
                >
                {isOpen && (
                  <ul className="space-y-2 border-t border-slate-200 p-3">
                    {g.returns.map((x) => (
                      <li key={x.id}>
                        {(() => {
                          const inner = (
                            <>
                              <span className="min-w-0">
                                <span className="block font-mono text-base font-semibold">{x.code}</span>
                                <span className="block text-sm text-slate-700">{formatDay(x.form_date)}</span>
                                <span className="block text-base text-slate-800">
                                  {(x.parcels ?? []).map((p) => `${p.barcode} (${kg(Number(p.weight_kg))})`).join(", ") || "no packages"}
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center justify-between gap-2 empty:hidden">
                                {!single && <StatusBadge large status={returnStage(x.status)} />}
                                {x.status === "completed" &&
                                  (x.return_form_files?.length ? (
                                    <span className="inline-flex items-center gap-1 text-sm text-green-800">
                                      <Paperclip className="h-4 w-4" aria-hidden="true" /> Proof of return
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-sm text-amber-800">
                                      <AlertTriangle className="h-4 w-4" aria-hidden="true" /> No proof of return
                                    </span>
                                  ))}
                                {canOperate && !single && (
                                  <span className="flex items-center gap-1 rounded-md border border-brand-600 px-3 py-2 text-base font-semibold text-brand-700">
                                    {x.status === "open" ? "Form" : "View"} <ChevronRight className="h-5 w-5" />
                                  </span>
                                )}
                              </span>
                            </>
                          );
                          const box = "flex min-h-16 flex-col gap-3 rounded-lg border border-slate-300 bg-white p-3 sm:flex-row sm:items-center sm:justify-between";
                          return canOperate ? (
                            <Link href={`/warehouse-inventory/returns/${x.id}`} className={`${box} active:bg-slate-50`}>
                              {inner}
                            </Link>
                          ) : (
                            <div className={box}>{inner}</div>
                          );
                        })()}
                      </li>
                    ))}
                  </ul>
                )}
                </WarehouseCard>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
