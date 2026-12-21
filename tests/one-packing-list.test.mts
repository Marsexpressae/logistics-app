// One packing list everywhere: after receiving, the Packing list card shows the warehouse packages. The helper is tested directly;
// the screens are read from the source.
import test from "node:test";
import assert from "node:assert/strict";
import { livePackages, packageTotals } from "../src/lib/packing-list.ts";
import type { Parcel } from "../src/lib/types.ts";

const p = (seq: number, extra: Partial<Parcel> = {}): Parcel =>
  ({ id: `p${seq}-${extra.round ?? 1}`, booking_id: "b", seq, barcode: `BK-1-P${seq}`, description: null, weight_kg: 10, status: "in_warehouse", warehouse_id: null, container_id: null, ...extra }) as Parcel;

test("livePackages drops repacked parcels and keeps returned and delivered ones", () => {
  const list = livePackages([p(1, { status: "repacked" }), p(2), p(3, { status: "returned" }), p(4, { status: "delivered" })]);
  assert.deepEqual(list.map((x) => x.seq), [2, 3, 4]);
});

test("livePackages orders by round, then serial; a parcel with no round counts as round 1", () => {
  const list = livePackages([p(1, { round: 2 }), p(3), p(2, { round: undefined }), p(1, { round: 3 })]);
  assert.deepEqual(list.map((x) => [x.round ?? 1, x.seq]), [[1, 2], [1, 3], [2, 1], [3, 1]]);
});

test("livePackages of only repacked parcels is empty (the driver's list is shown instead)", () => {
  assert.deepEqual(livePackages([p(1, { status: "repacked" })]), []);
});

test("packageTotals counts packages and rounds the weight to 2 decimals", () => {
  assert.deepEqual(packageTotals([p(1, { weight_kg: 10.005 }), p(2, { weight_kg: 10.005 }), p(3, { weight_kg: 10.005 })]), { count: 3, kg: 30.02 });
  assert.deepEqual(packageTotals([]), { count: 0, kg: 0 });
});

import { readFileSync } from "node:fs";
const read = (path: string) => readFileSync(path, "utf8");
const view = () => read("src/components/bookings/PackingList.tsx");

test("PackingList shows live warehouse packages, falls back to the driver's list, and is read-only", () => {
  const code = view();
  assert.match(code, /from\("parcels"\)/);
  assert.match(code, /neq\("status", "repacked"\)/);
  assert.ok(code.includes("livePackages") && code.includes("packageTotals"));
  assert.ok(code.includes("<ItemsCard"), "the driver's list is the fallback");
  assert.ok(code.includes('title="Packing list"'));
  assert.ok(code.includes("As counted by the warehouse") && code.includes("Change in Warehouse") && code.includes("warehouse.manage"));
  assert.ok(code.includes("StatusBadge"));
  for (const control of ["Pencil", "Trash2", "ArrowUp", "ArrowDown", "move_booking_item"]) assert.equal(code.includes(control), false, `no ${control}: the package view is read-only`);
  assert.equal(/text-xs/.test(code), false);
  assert.equal(/\bz-\d/.test(code), false);
  assert.match(code, /min-h-11/);
});

test("the booking page and the pickup page use PackingList, and the receipt still prints the driver's list", () => {
  for (const page of ["src/app/bookings/[id]/page.tsx", "src/app/pickups/[id]/page.tsx"]) {
    const code = read(page);
    assert.ok(code.includes("<PackingList"), `${page} renders PackingList`);
    assert.equal(code.includes("<ItemsCard"), false, `${page} no longer renders ItemsCard directly`);
  }
  const receipt = read("src/app/pickups/[id]/receipt/page.tsx");
  assert.equal(receipt.includes("PackingList"), false);
  assert.ok(receipt.includes('from("booking_items")'));
});
