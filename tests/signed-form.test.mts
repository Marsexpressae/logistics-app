// The signed return form: add a photo or scan to a completed return. The sample backend mirrors migration 0071 (the same rules run
// against the real database in db-tests/rules.test.mts); the screens are read from the source.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMockClient, freshMockData, setMockUser } from "../src/lib/mock-supabase.ts";
import { fileSize } from "../src/lib/format.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const read = (path: string) => readFileSync(path, "utf8");
const c: any = createMockClient(); // eslint-disable-line @typescript-eslint/no-explicit-any
const rpc = async (name: string, args?: R): Promise<{ data: any; error: { message: string } | null }> => c.rpc(name, args); // eslint-disable-line @typescript-eslint/no-explicit-any
const rows = async (t: string): Promise<R[]> => (await c.from(t).select("*")).data;
const msg = async (name: string, args: R) => (await rpc(name, args)).error?.message ?? "";
const randomId = () => "00000000-0000-4000-8000-" + String(Math.floor(Math.random() * 1e12)).padStart(12, "0");

async function aReturn(complete: boolean) {
  const b = (await c.from("bookings").insert({ sender_name: "Test Sender", sender_phone: "+971501112233", pickup_area: "Dubai", pickup_address: "Somewhere", pickup_date: "2026-10-05" }).select("*").single()).data as R;
  await c.from("bookings").update({ status: "collected" }).eq("id", b.id);
  const wh = (await rows("warehouses"))[0];
  await rpc("split_booking", { p_booking_id: b.id, p_warehouse_id: wh.id, p_parcels: [{ description: "A", weight_kg: 10 }, { description: "B", weight_kg: 12 }] });
  const ids = (await rows("parcels")).filter((p) => p.booking_id === b.id && p.status === "in_warehouse").map((p) => p.id as string);
  const id = (await rpc("prepare_return", { p_booking_id: b.id, p_parcel_ids: [ids[0]] })).data as string;
  if (complete) await rpc("complete_return", { p_return_id: id, p_received_by: "Ali" });
  return { id, booking: b };
}
const add = (id: string, name: string, type = "image/jpeg") => rpc("add_return_form_file", { p_return_id: id, p_path: `${id}/${name}`, p_file_name: name, p_content_type: type });

test("mock: a signed form file can be added to a completed return only, with checked input, up to 5", async () => {
  freshMockData();
  setMockUser("mock-user");
  const open = await aReturn(false);
  assert.match((await add(open.id, "a.jpg")).error?.message ?? "", /once the return is completed/);
  const done = await aReturn(true);
  assert.match(await msg("add_return_form_file", { p_return_id: done.id, p_path: "elsewhere/a.jpg", p_file_name: "a", p_content_type: "image/jpeg" }), /does not belong to this return/);
  assert.match((await add(done.id, "a.html", "text/html")).error?.message ?? "", /photos and PDF/);
  assert.match(await msg("add_return_form_file", { p_return_id: randomId(), p_path: "x/a.jpg", p_file_name: "a", p_content_type: "image/jpeg" }), /Return not found/);
  for (const n of ["1.jpg", "2.jpg", "3.jpg", "4.jpg", "5.jpg"]) assert.equal((await add(done.id, n)).error, null);
  assert.match((await add(done.id, "6.jpg")).error?.message ?? "", /up to 5/);
  assert.equal((await rows("return_form_files")).filter((f) => f.return_id === done.id).length, 5);
  const events = (await rows("booking_events")).filter((e) => e.booking_id === done.booking.id && e.kind === "return_form_added");
  assert.equal(events.length, 5);
});

test("mock: removing a file gives back its path and writes the history", async () => {
  freshMockData();
  setMockUser("mock-user");
  const done = await aReturn(true);
  await add(done.id, "a.jpg");
  const file = (await rows("return_form_files"))[0];
  assert.match(await msg("remove_return_form_file", { p_id: file.id, p_reason: "  " }), /reason/);
  assert.equal((await rows("return_form_files")).length, 1, "no reason, no removal");
  const removed = await rpc("remove_return_form_file", { p_id: file.id, p_reason: "Wrong form" });
  assert.equal(removed.data, file.path);
  assert.equal((await rows("return_form_files")).length, 0);
  const gone = (await rows("booking_events")).filter((e) => e.kind === "return_form_removed");
  assert.equal(gone.length, 1);
  assert.match(gone[0].reason, /Reason: Wrong form/);
  assert.match(await msg("remove_return_form_file", { p_id: file.id, p_reason: "x" }), /File not found/);
});

test("mock: the Completed list can tell which returns have a signed form (the embed the screens use)", async () => {
  freshMockData();
  setMockUser("mock-user");
  const done = await aReturn(true);
  await add(done.id, "a.jpg");
  const list = (await c.from("returns").select("*, return_form_files(id)").eq("id", done.id)).data as R[];
  assert.equal(list[0].return_form_files.length, 1);
});

const card = () => read("src/components/warehouse/SignedFormCard.tsx");

test("the Signed form card uses the private store and the two functions, takes photos and PDFs, and keeps to the project rules", () => {
  const code = card();
  assert.ok(code.includes('"return-forms"') && code.includes("storage.from(STORE)"), "the files go to the private store");
  for (const needle of ["add_return_form_file", "remove_return_form_file", "return_form_files", "shrinkImage", "createSignedUrls", "application/pdf", "MAX_FILES = 5", "Take photo or upload", "Not uploaded yet", "Add another page", "askText"]) {
    assert.ok(code.includes(needle), `the card should use ${needle}`);
  }
  assert.match(code, /type="file"/);
  assert.equal(/\b(window\.)?(confirm|alert|prompt)\(/.test(code), false, "no browser dialogs");
  assert.equal(/\bz-\d/.test(code), false);
  assert.equal(/text-xs/.test(code), false);
  assert.match(code, /min-h-11/);
  assert.match(code, /canUpload &&/);
  assert.match(code, /canRemove &&/);
  assert.ok(code.includes("print:hidden"));
});

test("the return form page shows the card for a completed return, for people who hand over and managers", () => {
  const page = read("src/app/warehouse-inventory/returns/[id]/page.tsx");
  assert.ok(page.includes("SignedFormCard"));
  assert.match(page, /r\.status === "completed" && /);
  assert.ok(page.includes('can("returns.complete")') && page.includes('can("returns.manage")'));
});

test("the Completed list marks each return with or without a signed form", () => {
  const list = read("src/components/warehouse/ReturnsList.tsx");
  assert.ok(list.includes("Proof of return") && list.includes("No proof of return"));
  assert.ok(read("src/app/warehouse-inventory/page.tsx").includes("return_form_files(id)"));
  assert.ok(read("src/lib/types.ts").includes("return_form_files"));
});

test("the booking history knows the two new kinds, and the audit log labels the table", () => {
  const history = read("src/components/bookings/ScheduleHistory.tsx");
  assert.ok(history.includes("return_form_added") && history.includes("return_form_removed"));
  assert.ok(read("src/lib/types.ts").includes('"return_form_removed"'));
  assert.ok(read("src/components/audit/AuditList.tsx").includes("return_form_files"));
});

test("migration 0071 adds the private store, the list and two functions with a fixed search path, and changes nothing existing", () => {
  const sql = read("supabase/migrations/0071_return_form_files.sql");
  assert.match(sql, /'return-forms', 'return-forms', false/);
  assert.match(sql, /create table return_form_files/);
  assert.match(sql, /function add_return_form_file\(p_return_id uuid, p_path text, p_file_name text, p_content_type text\)/);
  assert.match(sql, /function remove_return_form_file\(p_id uuid\)/);
  assert.equal((sql.match(/security definer set search_path = public/g) ?? []).length, 2);
  assert.match(sql, />= 5/);
  assert.equal(/drop table|drop function|alter table (?!booking_events|return_form_files)/i.test(sql), false);
});

test("the Signed form card also takes a pasted file (Ctrl+V) and a dragged file, with the same checks as the button", () => {
  const code = card();
  assert.match(code, /addEventListener\("paste"/, "a paste listener on the page");
  assert.ok(code.includes("clipboardData"));
  for (const needle of ["onDragOver", "onDragLeave", "onDrop", "dataTransfer", "Drag the proof of return here, or press Ctrl+V to paste it", "Drop the file to add it", "Added from the clipboard", "Drop or paste another page here, or"]) {
    assert.ok(code.includes(needle), `the card should use ${needle}`);
  }
  // typing in a box, or an open dialog, must not swallow a paste
  assert.ok(code.includes("isContentEditable") && code.includes('"INPUT"') && code.includes('"TEXTAREA"'));
  assert.ok(code.includes("dialog[open]"));
  // every way in goes through the one function that checks type, size and the limit of 5
  assert.equal((code.match(/storage\.from\(STORE\)\.upload/g) ?? []).length, 1, "one upload path");
  assert.match(code, /canUpload && room > 0/, "only people who may upload, and only while there is room");
  assert.match(code, /coarse:hidden/, "the paste and drag hint is left out on phones");
});

test("fileSize: a size for people, in KB under 1 MB and MB above, rounded", () => {
  assert.equal(fileSize(0), "0 KB");
  assert.equal(fileSize(500), "1 KB"); // never shows 0 KB for a real file
  assert.equal(fileSize(420 * 1024), "420 KB");
  assert.equal(fileSize(1024 * 1024), "1 MB");
  assert.equal(fileSize(2.34 * 1024 * 1024), "2.3 MB");
  assert.equal(fileSize(10 * 1024 * 1024), "10 MB");
});

test("mock: the store lists a folder with the size of each file (what the card reads to show sizes)", async () => {
  const store = (c.storage as { from: (b: string) => { upload: (p: string, f: Blob) => Promise<unknown>; list: (folder: string) => Promise<{ data: { name: string; metadata: { size: number } }[] }> } }).from("return-forms");
  await store.upload("folder-1/a.jpg", new Blob(["12345"]));
  const listed = await store.list("folder-1");
  assert.deepEqual(listed.data.map((f) => [f.name, f.metadata.size]), [["a.jpg", 5]]);
});

test("the Signed form card shows how far a save has got, and the size of each file", () => {
  const code = card();
  assert.ok(code.includes("fileSize"), "sizes are shown");
  assert.match(code, /storage\.from\(STORE\)\.list\(returnId\)/, "sizes come from the private store, no database change");
  assert.match(code, /Saving \$\{[^}]+\} of \$\{[^}]+\}/, "a multi-file save says which one it is on");
  assert.match(code, /role="status"/);
  assert.ok(code.includes("progress"));
});

test("removing a signed form file asks for a reason, and migration 0072 requires one", () => {
  const code = card();
  assert.match(code, /askText\(/);
  assert.match(code, /p_reason/);
  assert.equal(code.includes("confirmAction"), false);
  const sql = read("supabase/migrations/0072_remove_form_file_reason.sql");
  assert.match(sql, /remove_return_form_file\(p_id uuid, p_reason text\)/);
  assert.match(sql, /Enter the reason for removing this file/);
});
