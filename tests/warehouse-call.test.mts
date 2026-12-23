import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The warehouse phones customers from its own lists, without searching for the booking first.
const read = (f: string) => readFileSync(f, "utf8");

test("every warehouse list and the return page offer Call and WhatsApp", () => {
  for (const f of ["components/warehouse/WarehouseCard", "app/warehouse-inventory/returns/[id]/page"]) {
    assert.match(read(`src/${f}.tsx`), /<ContactButtons /, f);
  }
});

test("the warehouse queries load both customer numbers", () => {
  for (const f of ["app/warehouse-inventory/page.tsx", "components/warehouse/useReturnRequests.ts", "app/warehouse-inventory/returns/[id]/page.tsx"]) {
    const embeds = read(`src/${f}`).match(/booking:bookings\([^)]*\)/g) ?? [];
    assert.ok(embeds.length, f);
    for (const e of embeds) assert.match(e, /sender_phone, sender_whatsapp/, `${f}: ${e}`);
  }
});

test("every warehouse tab uses the one card, with round finger-sized icon buttons named for screen readers", () => {
  for (const f of ["IntakeList", "StockList", "ReturnsList", "ToPrepareList"]) {
    assert.match(read(`src/components/warehouse/${f}.tsx`), /<WarehouseCard/, f);
  }
  assert.match(read("src/components/warehouse/WarehouseCard.tsx"), /<ContactButtons icons /);
  assert.equal(read("src/components/warehouse/StockList.tsx").includes("<table"), false, "no second design for wide screens");
  const src = read("src/components/contact/ContactButtons.tsx");
  assert.match(src, /h-11 w-11[^"`]*rounded-full/);
  assert.equal(src.match(/aria-label=/g)?.length, 2);
});

test("an invoice with one return shows its button and status once, on the card", () => {
  const list = read("src/components/warehouse/ReturnsList.tsx");
  assert.match(list, /const single = g\.returns\.length === 1;/);
  assert.match(list, /\{!single && <StatusBadge large status=\{returnStage\(x\.status\)\} \/>\}/);
  assert.match(list, /\{canOperate && !single && \(/);
});
