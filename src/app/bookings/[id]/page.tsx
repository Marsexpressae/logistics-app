"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import AuditList from "@/components/audit/AuditList";
import BookingChangePanel from "@/components/bookings/BookingChangePanel";
import BookingForm from "@/components/bookings/BookingForm";
import DeleteBooking from "@/components/bookings/DeleteBooking";
import WarningBanner from "@/components/customers/WarningBanner";
import IdCard from "@/components/customers/IdCard";
import CustomerCard from "@/components/customers/CustomerCard";
import SalesRepEditor from "@/components/people/SalesRepEditor";
import CollectedDate from "@/components/bookings/CollectedDate";
import NotesCard from "@/components/bookings/NotesCard";
import TrackingLink from "@/components/bookings/TrackingLink";
import PackingList from "@/components/bookings/PackingList";
import PaymentsCard from "@/components/bookings/PaymentsCard";
import ReturnRequestCard from "@/components/bookings/ReturnRequestCard";
import ScheduleHistory from "@/components/bookings/ScheduleHistory";
import { Button, Card, ErrorMessage, StatusBadge, Loading } from "@/components/ui/form";
import { formatDate } from "@/lib/format";
import { useQuery } from "@/lib/hooks";
import { usePermissions } from "@/lib/profile-context";
import { withoutNoise } from "@/lib/audit-noise";
import { supabase } from "@/lib/supabase";
import type { AuditEntry, Booking, BookingItem, Payment } from "@/lib/types";
import BackLink from "@/components/ui/BackLink";
import { textLink } from "@/components/ui/links";

export default function EditBookingPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const booking = useQuery<Booking>(() => supabase.from("bookings").select("*, stage").eq("id", id).single());
  const { can } = usePermissions();
  const canPrint = usePermissions().can("documents.print");
  const canEdit = can("bookings.edit");
  const canSeeHistory = can("activity.view");
  // The full activity log needs the activity.view permission (the database enforces it too).
  const history = useQuery<AuditEntry[]>(() =>
    canSeeHistory
      ? supabase.from("audit_log").select("*").eq("booking_id", id).order("id", { ascending: false })
      : Promise.resolve({ data: [], error: null })
  );
  const historyShown = withoutNoise(history.data ?? []); // moves of packing-list items are left out (they stay in the database)
  const items = useQuery<BookingItem[]>(() =>
    supabase.from("booking_items").select("*").eq("booking_id", id).order("position").order("id")
  );
  const payments = useQuery<Payment[]>(() =>
    supabase.from("payments").select("*").eq("booking_id", id).order("created_at")
  );
  const seesMoney = can("accounts.view") || can("pickups.collect") || can("payments.manage");
  const [editNumbers, setEditNumbers] = useState(false);
  const canSetNumbers = can("numbers.edit");
  const [changes, setChanges] = useState(0); // bumps after a reschedule/cancel so the history refreshes

  const b = booking.data;
  if (booking.loading) return <Loading />;
  if (!b) return <ErrorMessage message={booking.error ?? "Booking not found"} />;

  return (
    <>
      <BackLink href="/bookings" className="mb-1">Bookings</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title={`${canEdit ? "Edit" : "View"} ${b.code}`}
          description={`${b.invoice_no ? `Invoice ${b.invoice_no}. ` : "No invoice yet (issued when collected). "}${canEdit ? "Update details, reassign the driver, reschedule or cancel." : "You can view this booking but not change it."}`}
        />
        <div className="flex items-center gap-3">
          <StatusBadge status={b.stage ?? b.status} />
          {canPrint && (
            <Link href={`/pickups/${id}/receipt`} className={textLink}>
              <Printer className="h-4 w-4" /> Receipt
            </Link>
          )}
        </div>
      </div>

      {b.status === "cancelled" && (
        <p className="mb-4 max-w-3xl rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          <span className="font-medium">Cancelled{b.cancelled_at ? ` on ${formatDate(b.cancelled_at)}` : ""}.</span>{" "}
          Reason: {b.cancellation_reason}
        </p>
      )}

      {/* Reschedule / cancel, each with a reason. The other party is notified automatically. */}
      <div className="mb-4 max-w-3xl">
        <BookingChangePanel
          booking={b}
          onChanged={() => {
            booking.reload();
            history.reload();
            setChanges((n) => n + 1);
          }}
        />
      </div>

      {/* The customer comes first, shown once. The form below only holds the pickup. */}
      <div className="mb-4 max-w-3xl space-y-4">
        <WarningBanner bookingId={id} />
        {canSetNumbers && (
          <Card title="Numbers">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase text-slate-500">Booking number</dt>
                <dd className="font-mono text-base text-slate-900">{b.code}</dd>
              </div>
              {b.invoice_no && (
                <div>
                  <dt className="text-xs font-medium uppercase text-slate-500">Invoice number</dt>
                  <dd className="font-mono text-base text-slate-900">{b.invoice_no}</dd>
                </div>
              )}
            </dl>
            {canEdit && !editNumbers && (
              <Button
                variant="secondary"
                className="mt-3"
                onClick={() => {
                  setEditNumbers(true);
                  setTimeout(() => document.getElementById("numbers-editor")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
                }}
              >
                Change numbers
              </Button>
            )}
          </Card>
        )}
        <CustomerCard bookingId={id} />
        <Card title="Sales rep">
          <SalesRepEditor table="bookings" id={id} currentId={b.sales_rep_id ?? null} currentName={b.sales_rep_name ?? null} label="Who made this sale" canChange={can("sales_rep.change")} onSaved={() => { booking.reload(); history.reload(); }} />
        </Card>
        {b.collected_at && <CollectedDate bookingId={id} collectedAt={b.collected_at} canEdit={canEdit} onChanged={() => { booking.reload(); history.reload(); }} />}
      </div>

      {/* Without bookings.edit the whole form is read-only (the database blocks the write anyway). */}
      <fieldset disabled={!canEdit} className="min-w-0 border-0 p-0">
        <BookingForm key={b.updated_at} booking={b} numbersOpen={editNumbers} submitLabel="Save changes" onSaved={() => router.push("/bookings")} />
      </fieldset>

      {/* The same package list and payments the driver sees on the pickup page. */}
      <div className="mt-6 max-w-3xl space-y-4">
        <IdCard bookingId={id} />
        <NotesCard bookingId={id} />
        <TrackingLink booking={b} />
        <PackingList bookingId={id} status={b.status} items={items.data ?? []} onChanged={() => { items.reload(); history.reload(); }} />
        <ReturnRequestCard bookingId={id} collected={b.status === "collected" || b.status === "at_warehouse"} onChanged={() => setChanges((n) => n + 1)} />
        {seesMoney && (
          <PaymentsCard
            booking={b}
            payments={payments.data ?? []}
            onChanged={() => {
              payments.reload();
              history.reload();
            }}
          />
        )}
      </div>

      <div className="mt-6 space-y-6">
        <ScheduleHistory bookingId={id} reloadKey={changes} />
        {canSeeHistory && !!historyShown.length && (
          <Card title="Activity log" className="max-w-3xl">
            <AuditList entries={historyShown} />
          </Card>
        )}
        <DeleteBooking booking={b} />
      </div>
    </>
  );
}
