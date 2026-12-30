import assert from "node:assert/strict";
import { test } from "node:test";
import { staffGreeting } from "./staff-greeting.ts";

test("staff greeting follows the Zurich time of day", () => {
  assert.equal(staffGreeting(new Date("2026-02-02T03:59:00Z")), "Noch wach?");
  assert.equal(staffGreeting(new Date("2026-02-02T04:00:00Z")), "Guten Morgen");
  assert.equal(staffGreeting(new Date("2026-02-02T10:00:00Z")), "Hey zurück");
  assert.equal(staffGreeting(new Date("2026-02-02T16:00:00Z")), "Guten Abend");
  assert.equal(staffGreeting(new Date("2026-02-02T21:00:00Z")), "Noch wach?");
});
