"use client";

import Link from "next/link";
import { Suspense } from "react";
import BackLink from "@/components/ui/BackLink";
import PageHeader from "@/components/ui/PageHeader";
import { Card, ErrorMessage, Loading } from "@/components/ui/form";
import { formatDate, formatDay } from "@/lib/format";
import { useQuery } from "@/lib/hooks";
import { usePermissions } from "@/lib/profile-context";
import { requestLine, requestScope } from "@/lib/return-requests";
import { supabase } from "@/lib/supabase";
import type { ReturnForm, ReturnRequest } from "@/lib/types";

const none = Promise.resolve({ data: [], error: null });

/** Cancelled return requests and return forms. They are left out of the Returns tab; managers can look them up here. */
function CancelledReturns() {
  const { can } = usePermissions();
  const allowed = can("returns.manage");
  const forms = useQuery<ReturnForm[]>(
    () => (allowed ? (supabase.from("returns").select("*, booking:bookings(code, invoice_no, sender_name)").eq("status", "cancelled").order("created_at", { ascending: false }).limit(100) as never) : (none as never)),
    [allowed]
  );
  const requests = useQuery<ReturnRequest[]>(
    () => (allowed ? (supabase.from("return_requests").select("*, booking:bookings(code, invoice_no, sender_name)").eq("status", "cancelled").order("closed_at", { ascending: false }).limit(100) as never) : (none as never)),
    [allowed]
  );
  if (!allowed) return <p className="text-sm text-slate-700">Only managers can see cancelled returns.</p>;
  if (forms.loading || requests.loading) return <Loading />;
  return (
    <div className="max-w-3xl space-y-4">
      <BackLink href="/settings">Back to Settings</BackLink>
      <PageHeader title="Cancelled returns" description="Return requests and return forms that were cancelled. The latest 100 of each are shown." />
      <ErrorMessage message={forms.error ?? requests.error} />
      <Card title="Cancelled return forms">
        {!forms.data?.length ? (
          <p className="text-sm text-slate-700">None.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {forms.data.map((x) => (
              <li key={x.id}>
                <Link href={`/warehouse-inventory/returns/${x.id}`} className="flex min-h-11 flex-col justify-center py-2 active:bg-slate-50">
                  <span className="font-mono text-base font-semibold text-brand-700">{x.code}</span>
                  <span className="text-sm text-slate-700">
                    {x.booking?.invoice_no ?? x.booking?.code} · {x.booking?.sender_name} · {formatDay(x.form_date)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Cancelled return requests">
        {!requests.data?.length ? (
          <p className="text-sm text-slate-700">None.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {requests.data.map((r) => (
              <li key={r.id} className="py-2">
                <span className="block font-mono text-base font-semibold">{requestLine(r)}</span>
                <span className="block text-sm text-slate-700">
                  {requestScope(r)} · asked by {r.requested_by_name ?? "a colleague"}, cancelled by {r.closed_by_name ?? "a colleague"}
                  {r.closed_at ? `, ${formatDate(r.closed_at)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CancelledReturns />
    </Suspense>
  );
}
