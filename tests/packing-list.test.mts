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
