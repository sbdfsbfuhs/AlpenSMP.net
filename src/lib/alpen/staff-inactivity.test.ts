import assert from "node:assert/strict";
import test from "node:test";
import {
  formatMinecraftActivitySlot,
  formatStaffLastSeenAge,
  isStaffInactive,
  isStaffInactiveForHours,
  isStaffInactiveOnWebsiteAndMinecraft,
  latestMinecraftActivityAt,
  latestMinecraftActivitySlot,
  staffAbsenceDaysRemaining,
  staffActivityBaselineAfterAbsences,
  staffInactivityHours,
  staffInactivityThreshold,
} from "./staff-inactivity.ts";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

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

test("staff inactivity threshold defaults to two days and migrates the previous default", () => {
  assert.equal(staffInactivityThreshold(undefined), 2);
  assert.equal(staffInactivityThreshold(3), 2);
  assert.equal(staffInactivityThreshold(3, 2), 3);
  assert.equal(staffInactivityThreshold(2.6), 3);
  assert.equal(staffInactivityThreshold(0), 1);
  assert.equal(staffInactivityThreshold(31), 30);
});

test("staff inactivity in hours defaults to two days and migrates the previous default", () => {
  assert.equal(staffInactivityHours(undefined), 48);
  assert.equal(staffInactivityHours(72), 48);
  assert.equal(staffInactivityHours(72, 2), 72);
  assert.equal(staffInactivityHours(2.6), 3);
  assert.equal(staffInactivityHours(0), 1);
  assert.equal(staffInactivityHours(721), 720);
});

test("legacy inactivity defaults reach the two-day cutoff exactly", () => {
  const now = Date.UTC(2026, 11, 3);
  const websiteThreshold = staffInactivityThreshold(3);
  const minecraftThreshold = staffInactivityHours(72);

  assert.equal(isStaffInactive(now - 2 * DAY_MS + 1, websiteThreshold, now), false);
  assert.equal(isStaffInactive(now - 2 * DAY_MS, websiteThreshold, now), true);
  assert.equal(isStaffInactiveForHours(now - 48 * HOUR_MS + 1, minecraftThreshold, now), false);
  assert.equal(isStaffInactiveForHours(now - 48 * HOUR_MS, minecraftThreshold, now), true);
});

test("red inactivity requires both website days and Minecraft hours to be exceeded", () => {
  const now = Date.UTC(2026, 11, 3);
  const websiteLastSeen = now - 4 * DAY_MS;
  const minecraftLastSeen = now - 4 * HOUR_MS;

  assert.equal(isStaffInactive(websiteLastSeen, 3, now), true);
  assert.equal(isStaffInactiveForHours(minecraftLastSeen, 5, now), false);
  assert.equal(isStaffInactiveOnWebsiteAndMinecraft(websiteLastSeen, 3, minecraftLastSeen, 5, now), false);
  assert.equal(isStaffInactiveOnWebsiteAndMinecraft(websiteLastSeen, 3, now - 6 * HOUR_MS, 5, now), true);
  assert.equal(isStaffInactiveOnWebsiteAndMinecraft(now - DAY_MS, 3, now - 6 * HOUR_MS, 5, now), false);
});

test("Minecraft activity uses the end of the latest active hour bucket", () => {
  const now = Date.UTC(2026, 11, 3, 10, 30);

  assert.equal(
    latestMinecraftActivityAt({
      hourly: {
        "2026-12-02": { "22": { active: 10 } },
        "2026-12-03": { "09": { active: 2 }, "10": { active: 5 } },
      },
    }, now),
    now,
  );
  assert.equal(latestMinecraftActivityAt({ "2026-12-02": { "22": { active: 0 } } }, now), null);
  assert.equal(latestMinecraftActivityAt({ invalid: { "22": { active: 10 } } }, now), null);
  assert.equal(
    latestMinecraftActivityAt({ active: { daily: { "2026-12-03": 60 } } }, now),
    Date.UTC(2026, 11, 4),
  );
});

test("Minecraft last-seen display uses the latest Zurich hour bucket and labels its precision", () => {
  const now = Date.parse("2026-12-03T09:30:00.000Z");
  const slot = latestMinecraftActivitySlot({
    hourly: {
      "2026-12-02": { "23": { active: 10 } },
      "2026-12-03": {
        "09": { active: 2 },
        "10": { active: 5 },
        "11": { active: 20 },
      },
    },
  }, now);

  assert.deepEqual(slot, { date: "2026-12-03", hour: 10, kind: "active" });
  assert.ok(slot);
  assert.equal(formatMinecraftActivitySlot(slot, now), "Aktiv · Heute · ca. 10:00–11:00 Uhr");
});

test("Minecraft last-seen display includes AFK hours without treating them as active", () => {
  const now = Date.parse("2026-12-03T09:30:00.000Z");
  const slot = latestMinecraftActivitySlot({
    hourly: {
      "2026-12-03": {
        "9": { active: 0, afk: 600 },
      },
    },
  }, now);

  assert.deepEqual(slot, { date: "2026-12-03", hour: 9, kind: "afk" });
  assert.ok(slot);
  assert.equal(formatMinecraftActivitySlot(slot, now), "AFK · Heute · ca. 09:00–10:00 Uhr");
  assert.equal(latestMinecraftActivityAt({
    hourly: { "2026-12-03": { "9": { active: 0, afk: 600 } } },
  }, now), null);
});

test("Minecraft daily-only data is shown without inventing an hour", () => {
  const now = Date.parse("2026-12-03T09:30:00.000Z");
  const slot = latestMinecraftActivitySlot({
    active: { daily: { "2026-12-02": 60, "2026-12-04": 30 } },
  }, now);

  assert.deepEqual(slot, { date: "2026-12-02", hour: null, kind: "active" });
  assert.ok(slot);
  assert.equal(formatMinecraftActivitySlot(slot, now), "Aktiv · 02.12.2026 · nur Tageswert");
});

test("Minecraft daily summaries identify days with both active and AFK time", () => {
  const now = Date.parse("2026-12-03T09:30:00.000Z");
  const slot = latestMinecraftActivitySlot({
    active: { daily: { "2026-12-02": 60 } },
    afk: { daily: { "2026-12-02": 120 } },
  }, now);

  assert.deepEqual(slot, { date: "2026-12-02", hour: null, kind: "mixed" });
  assert.ok(slot);
  assert.equal(formatMinecraftActivitySlot(slot, now), "Aktiv-/AFK-Zeit · 02.12.2026 · nur Tageswert");
});

test("Minecraft last-seen display falls back to legacy connection data without calling it active", () => {
  const now = Date.parse("2026-12-03T09:30:00.000Z");
  const slot = latestMinecraftActivitySlot({
    legacy: {
      daily: { "2026-12-01": 3600 },
      weekly: { "2026-11-30": 7200 },
    },
  }, now);

  assert.deepEqual(slot, { date: "2026-12-01", hour: null, kind: "legacy" });
  assert.ok(slot);
  assert.equal(
    formatMinecraftActivitySlot(slot, now),
    "Historische Verbindungszeit · 01.12.2026 · nur Tageswert",
  );
});

test("Minecraft last-seen display labels legacy week aggregates at weekly precision", () => {
  const now = Date.parse("2026-12-03T09:30:00.000Z");
  const slot = latestMinecraftActivitySlot({
    legacy: { weekly: { "2026-11-23": 3600, "2026-11-30": 7200 } },
  }, now);

  assert.deepEqual(slot, {
    date: "2026-11-30",
    hour: null,
    kind: "legacy",
    precision: "week",
  });
  assert.ok(slot);
  assert.equal(formatMinecraftActivitySlot(slot, now), "Historische Verbindungszeit · Woche ab 30.11.2026");
});

test("staff roster last-seen labels use Zurich calendar days and correct singular/plural", () => {
  const now = Date.parse("2026-12-16T21:12:00+01:00");

  assert.equal(formatStaffLastSeenAge(Date.parse("2026-12-16T19:24:00+01:00"), now), "heute");
  assert.equal(
    formatStaffLastSeenAge(Date.parse("2026-12-15T23:59:00+01:00"), Date.parse("2026-12-16T00:01:00+01:00")),
    "vor 1 Tag",
  );
  assert.equal(
    formatStaffLastSeenAge(Date.parse("2026-12-14T12:00:00+01:00"), now),
    "vor 2 Tagen",
  );
});

test("staff inactivity resumes from the local return date after an absence", () => {
  const lastSeen = Date.parse("2026-12-10T12:00:00+01:00");
  const now = Date.parse("2026-12-16T21:12:00+01:00");
  const result = staffActivityBaselineAfterAbsences(
    lastSeen,
    [{ from: "2026-12-12", until: "2026-12-15" }],
    now,
  );

  assert.notEqual(result.resumedAt, null);
  assert.equal(formatStaffLastSeenAge(result.timestamp, now), "heute");
  assert.equal(isStaffInactive(result.timestamp, 3, now), false);
  const later = Date.parse("2026-12-19T00:05:00+01:00");
  assert.equal(
    isStaffInactive(
      staffActivityBaselineAfterAbsences(
        lastSeen,
        [{ from: "2026-12-12", until: "2026-12-15" }],
        later,
      ).timestamp,
      3,
      later,
    ),
    true,
  );
});

test("an active absence is not treated as a completed return and its remaining days are counted", () => {
  const lastSeen = Date.parse("2026-12-10T12:00:00+01:00");
  const now = Date.parse("2026-12-16T21:12:00+01:00");
  const result = staffActivityBaselineAfterAbsences(
    lastSeen,
    [{ from: "2026-12-12", until: "2026-12-18" }],
    now,
  );

  assert.equal(result.timestamp, lastSeen);
  assert.equal(result.resumedAt, null);
  assert.equal(staffAbsenceDaysRemaining("2026-12-18", "2026-12-16"), 2);
  assert.equal(staffAbsenceDaysRemaining("2026-12-16", "2026-12-16"), 0);
  assert.equal(staffAbsenceDaysRemaining("2026-12-15", "2026-12-16"), null);
});
