"use client";

import { useState } from "react";
import ReturnsList from "@/components/warehouse/ReturnsList";
import ToPrepareList from "@/components/warehouse/ToPrepareList";
import type { StockParcel } from "@/components/warehouse/types";
import type { ReturnForm, ReturnRequest } from "@/lib/types";

type Filter = "requested" | "ready" | "completed";

const FILTERS: { key: Filter; label: string; hint: string }[] = [
  { key: "requested", label: "Requested", hint: "Return requested. The warehouse finds the packages, then marks them ready." },
  { key: "ready", label: "Ready", hint: "Return ready. Print the form, hand over the packages and have it signed." },
  { key: "completed", label: "Completed", hint: "Return completed. Handed over to the customer." },
];

/**
 * The Returns tab: three stages with a filter for each. Requested = the office asked, the warehouse has not marked the packages ready yet.
 * Ready = a return form is made and waits for the customer. Completed = handed over. Cancelled returns are in none of them (Settings keeps them).
 * Until someone picks a filter, it shows Requested, or Ready when nothing is requested.
 */
export default function ReturnsTab({ requests, returns, hasAny, parcels, canPrepare, canOpenReturn, onChanged, openReturns, setOpenReturns }: {
  requests: ReturnRequest[];
  returns: ReturnForm[];
  hasAny: boolean;
  parcels: StockParcel[];
  canPrepare: boolean;
  canOpenReturn: boolean;
  onChanged: () => void;
  openReturns: string[];
  setOpenReturns: (v: string[]) => void;
}) {
  const [chosen, setChosen] = useState<Filter | null>(null);
  const ready = returns.filter((r) => r.status === "open");
  const completed = returns.filter((r) => r.status === "completed");
  const counts: Record<Filter, number> = { requested: requests.length, ready: ready.length, completed: completed.length };
  const filter: Filter = chosen ?? (requests.length || !ready.length ? "requested" : "ready");
  const listProps = { canOperate: canOpenReturn, openReturns, setOpenReturns };

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Return stage" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const on = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={on}
              onClick={() => setChosen(f.key)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-medium ${on ? "bg-brand-600 text-white" : "border border-slate-300 bg-white text-slate-800"}`}
            >
              {f.label}
              <span className={`rounded-full px-2 text-sm ${on ? "bg-white/25" : "bg-slate-100 text-slate-700"}`}>{counts[f.key]}</span>
            </button>
          );
        })}
      </div>
      <p className="text-sm text-slate-600">{FILTERS.find((f) => f.key === filter)!.hint}</p>
      {filter === "requested" && <ToPrepareList requests={requests} parcels={parcels} canPrepare={canPrepare} canCancel={canPrepare} onChanged={onChanged} />}
      {filter === "ready" && (
        <ReturnsList list={ready} hasAny={hasAny && returns.length > 0} empty="Nothing is ready for return." {...listProps} />
      )}
      {filter === "completed" && (
        <ReturnsList list={completed} hasAny={hasAny && returns.length > 0} empty="No returns have been handed over yet." {...listProps} />
      )}
    </div>
  );
}
