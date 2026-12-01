// Return stages: Requested → Ready → Completed, by package. The sample backend mirrors migration 0070 (the same rules run against
// the real database in db-tests/rules.test.mts); the screens are read from the source.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMockClient, freshMockData, setMockUser } from "../src/lib/mock-supabase.ts";
import { returnStage } from "../src/lib/return-requests.ts";
import { STATUS } from "../src/lib/status.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const read = (path: string) => readFileSync(path, "utf8");
const c: any = createMockClient(); // eslint-disable-line @typescript-eslint/no-explicit-any
const rpc = async (name: string, args?: R): Promise<{ data: any; error: { message: string } | null }> => c.rpc(name, args); // eslint-disable-line @typescript-eslint/no-explicit-any
const rows = async (t: string): Promise<R[]> => (await c.from(t).select("*")).data;
const msg = async (name: string, args: R) => (await rpc(name, args)).error?.message ?? "";

async function received(status = "collected") {
  const b = (await c.from("bookings").insert({ sender_name: "Test Sender", sender_phone: "+971501112233", pickup_area: "Dubai", pickup_address: "Somewhere", pickup_date: "2026-10-05" }).select("*").single()).data as R;
  await c.from("bookings").update({ status }).eq("id", b.id);
  const wh = (await rows("warehouses"))[0];
  await rpc("split_booking", { p_booking_id: b.id, p_warehouse_id: wh.id, p_parcels: [{ description: "A", weight_kg: 10 }, { description: "B", weight_kg: 12 }, { description: "C", weight_kg: 8 }] });
  const ids = (await rows("parcels")).filter((p) => p.booking_id === b.id && p.status === "in_warehouse").sort((x, y) => x.seq - y.seq).map((p) => p.id as string);
  return { booking: b, ids };
}
const ask = (booking: string, ids: string[] | null = null) => rpc("request_return", { p_booking_id: booking, p_note: null, p_needed_by: null, p_parcel_ids: ids });

test("the stages have their agreed names, and a form's status maps onto them", () => {
  assert.equal(STATUS.return_requested.label, "Return requested");
  assert.equal(STATUS.return_ready.label, "Return ready");
  assert.equal(STATUS.return_completed.label, "Return completed");
  assert.equal(STATUS.ready_for_return.label, "Return ready", "a package on a form uses the same words");
  assert.equal(returnStage("open"), "return_ready");
  assert.equal(returnStage("completed"), "return_completed");
  assert.equal(returnStage("cancelled"), "cancelled");
});

test("mock: one booking can have several open requests for different packages, never the same package twice", async () => {
  freshMockData();
  setMockUser("mock-user");
  const { booking, ids } = await received();
  assert.equal((await ask(booking.id, [ids[0]])).error, null);
  assert.equal((await ask(booking.id, [ids[2]])).error, null);
  assert.match(await msg("request_return", { p_booking_id: booking.id, p_parcel_ids: [ids[0], ids[1]] }), /already has an open return request for those packages/);
  assert.match((await ask(booking.id)).error?.message ?? "", /already has an open return request/);
  assert.equal((await ask(booking.id, [ids[1]])).error, null);
  assert.equal((await rows("return_requests")).filter((r) => r.booking_id === booking.id && r.status === "open").length, 3);
});

test("mock: a request naming no packages is allowed before they are found, once the booking is collected", async () => {
  freshMockData();
  setMockUser("mock-user");
  const collected = (await received()).booking;
  const empty = (await c.from("bookings").insert({ sender_name: "T", sender_phone: "+971501112233", pickup_area: "Dubai", pickup_address: "S", pickup_date: "2026-10-05" }).select("*").single()).data as R;
  await c.from("bookings").update({ status: "collected" }).eq("id", empty.id);
  assert.equal((await ask(empty.id)).error, null);
  const booked = (await c.from("bookings").insert({ sender_name: "T", sender_phone: "+971501112233", pickup_area: "Dubai", pickup_address: "S", pickup_date: "2026-10-05" }).select("*").single()).data as R;
  assert.match((await ask(booked.id)).error?.message ?? "", /has not been collected yet/);
  assert.ok(collected);
});

test("mock: preparing a form closes only the requests it covers", async () => {
  freshMockData();
  setMockUser("mock-user");
  const { booking, ids } = await received();
  const one = (await ask(booking.id, [ids[0]])).data as string;
  const three = (await ask(booking.id, [ids[2]])).data as string;
  const form = await rpc("prepare_return", { p_booking_id: booking.id, p_parcel_ids: [ids[0]] });
  assert.equal(form.error, null);
  const all = await rows("return_requests");
  assert.equal(all.find((r) => r.id === one)?.status, "prepared");
  assert.equal(all.find((r) => r.id === three)?.status, "open");
});

test("the Returns tab has three filters, Requested, Ready and Completed, with counts, and leaves cancelled returns out", () => {
  const code = read("src/components/warehouse/ReturnsTab.tsx");
  for (const word of ["Requested", "Ready", "Completed"]) assert.ok(code.includes(`"${word}"`), `a ${word} filter`);
  assert.match(code, /status === "open"/);
  assert.match(code, /status === "completed"/);
  assert.equal(code.includes('status === "cancelled"'), false, "cancelled forms are in no filter");
  assert.match(code, /aria-pressed/);
  assert.match(code, /min-h-11/);
});

test("the warehouse page uses the Returns tab, stays under 300 lines, and the stock list asks for returns", () => {
  const page = read("src/app/warehouse-inventory/page.tsx");
  assert.ok(page.includes("ReturnsTab"));
  assert.ok(page.split("\n").length < 300, "the Warehouse page stays under 300 lines");
  assert.ok(page.includes('"request_return"'), "the button on the stock list raises a request");
  assert.equal(page.includes('"prepare_return"'), false, "the stock list no longer makes the form directly");
  const stock = read("src/components/warehouse/StockList.tsx");
  assert.ok(stock.includes("Request Return"));
  assert.equal(stock.includes("Return selected"), false);
});

test("a request card says Mark ready, and says when the packages are not in the warehouse yet", () => {
  const code = read("src/components/warehouse/ToPrepareList.tsx");
  assert.ok(code.includes("Mark ready"));
  assert.equal(code.includes("Prepare return"), false);
  assert.ok(code.includes("not in the warehouse yet"));
});

test("cancelled returns are kept in Settings, for people who may manage returns", () => {
  const page = read("src/app/settings/returns/page.tsx");
  assert.ok(page.includes('can("returns.manage")'));
  assert.ok(page.includes('"cancelled"'));
  assert.ok(read("src/app/settings/page.tsx").includes("/settings/returns"));
});

test("the Return card on the booking page shows every open request of the booking", () => {
  const code = read("src/components/bookings/ReturnRequestCard.tsx");
  assert.equal(code.includes("limit(1)"), false);
  assert.ok(code.includes('eq("status", "open")'));
});
