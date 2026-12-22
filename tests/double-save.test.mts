import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// A saved booking leaves the page. Turning the button back on before that lets a second tap save it twice.
test("the booking form's save button comes back only when saving failed", () => {
  const src = readFileSync("src/components/bookings/BookingForm.tsx", "utf8");
  assert.equal(src.match(/setBusy\(false\)/g)?.length, 1);
  assert.match(src, /if \(error\) \{\s+setBusy\(false\);/);
});
