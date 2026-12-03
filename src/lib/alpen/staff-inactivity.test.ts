import assert from "node:assert/strict";
import test from "node:test";
import { isStaffInactive, staffInactivityThreshold } from "./staff-inactivity.ts";

const DAY_MS = 86_400_000;

test("staff inactivity follows the configured threshold and treats missing presence as inactive", () => {
  const now = Date.UTC(2026, 11, 3);

  assert.equal(isStaffInactive(null, 3, now), true);
  assert.equal(isStaffInactive(now - 3 * DAY_MS + 1, 3, now), false);
  assert.equal(isStaffInactive(now - 3 * DAY_MS, 3, now), true);
  assert.equal(isStaffInactive(now + DAY_MS, 3, now), false);
});

test("staff inactivity rejects an invalid threshold", () => {
  assert.throws(() => isStaffInactive(1, 0, 2), /zwischen 1 und 30 Tagen/);
  assert.throws(() => isStaffInactive(1, 31, 2), /zwischen 1 und 30 Tagen/);
});

test("staff inactivity threshold keeps the roster default and clamps configured values", () => {
  assert.equal(staffInactivityThreshold(undefined), 3);
  assert.equal(staffInactivityThreshold(2.6), 3);
  assert.equal(staffInactivityThreshold(0), 1);
  assert.equal(staffInactivityThreshold(31), 30);
});
