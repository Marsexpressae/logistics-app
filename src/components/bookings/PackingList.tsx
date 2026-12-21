"use client";

import Link from "next/link";
import ItemsCard from "@/components/bookings/ItemsCard";
import { Card, ErrorMessage, StatusBadge } from "@/components/ui/form";
import { kg } from "@/lib/format";
import { useQuery } from "@/lib/hooks";
import { livePackages, packageTotals } from "@/lib/packing-list";
import { usePermissions } from "@/lib/profile-context";
import { supabase } from "@/lib/supabase";
import type { BookingItem, Parcel } from "@/lib/types";

type Props = { bookingId: string; status: string; items: BookingItem[]; onChanged: () => void };
type Row = Parcel & { warehouse: { code: string } | null };

/**
 * The one packing list. Before the warehouse has received the booking it is the driver's list (ItemsCard, editable as before).
 * Once the booking has live warehouse packages, the same card shows those packages, so a merge, split or repack in the warehouse
 * shows on the booking page and the pickup page alike. The package view is read-only: changes go through the warehouse tools,
 * so printed stickers stay correct. People who cannot read parcels (the database returns none) keep seeing the driver's list.
 */
export default function PackingList({ bookingId, status, items, onChanged }: Props) {
  const { can } = usePermissions();
  const parcels = useQuery<Row[]>(() => supabase.from("parcels").select("*, warehouse:warehouses(code)").eq("booking_id", bookingId).neq("status", "repacked"), [bookingId]);
  const packages = livePackages(parcels.data ?? []);
  if (!packages.length) return <ItemsCard bookingId={bookingId} status={status} items={items} onChanged={onChanged} />;

  const { count, kg: totalKg } = packageTotals(packages);
  return (
    <Card title="Packing list">
      <ErrorMessage message={parcels.error} />
      <ul className="mb-3 divide-y divide-slate-100">
        {(packages as Row[]).map((p, n) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2">
            <span className="flex min-w-0 items-start gap-3">
              <span className="w-6 shrink-0 text-right font-medium tabular-nums text-slate-600">{n + 1}.</span>
              <span className="min-w-0 break-words">
                <span className="block font-medium text-slate-900">
                  {p.barcode} · {p.description || "No description"}
                </span>
                <span className="block text-sm text-slate-600">
                  {kg(Number(p.weight_kg))}
                  {p.warehouse ? ` · WH ${p.warehouse.code}${p.position ? ` / ${p.position}` : ""}` : ""}
                </span>
              </span>
            </span>
            <StatusBadge status={p.status} />
          </li>
        ))}
        <li className="flex justify-between py-2 font-medium">
          <span>
            Total · {count} {count === 1 ? "package" : "packages"}
          </span>
          <span>{kg(totalKg)}</span>
        </li>
      </ul>
      <p className="text-sm text-slate-700">As counted by the warehouse. Changes are made in the Warehouse.</p>
      {can("warehouse.manage") && (
        <Link href="/warehouse-inventory" className="mt-3 inline-flex min-h-11 items-center rounded-md border border-slate-300 px-4 text-sm font-medium text-brand-700 hover:bg-slate-50">
          Change in Warehouse
        </Link>
      )}
    </Card>
  );
}
