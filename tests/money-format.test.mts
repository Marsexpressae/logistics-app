import { test } from "node:test";
import assert from "node:assert/strict";
import { money } from "../src/lib/format.ts";

const plain = (n: number) => money(n).replace(/[^\d.,-]/g, "");

test("whole amounts show without decimals, real fils still show", () => {
  assert.equal(plain(802), "802");
  assert.equal(plain(1000), (1000).toLocaleString());
  assert.equal(plain(0), "0");
  assert.equal(plain(802.5), "802.50");
  assert.equal(plain(0.05), "0.05");
  assert.equal(plain(801.9999999), "802"); // adding up can leave a tiny remainder
});
