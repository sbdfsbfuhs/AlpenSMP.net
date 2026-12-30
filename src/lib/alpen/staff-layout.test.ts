import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_STAFF_QUICK_TABS,
  moveStaffLayoutTab,
  normalizeStaffLayout,
  staffLayoutForView,
} from "./staff-layout.ts";
import {
  countStaffNotifications,
  mergeStaffSeen,
  normalizeStaffSeen,
  sumStaffNotifications,
} from "./staff-notifications.ts";

test("role preview uses a complete role navigation instead of the owner's saved layout", () => {
  const layout = staffLayoutForView(
    { quickTabs: ["users"], moreTabs: [] },
    true,
    ["stream"],
    ["moderation", "roster", "absence"],
  );

  assert.deepEqual(layout, { quickTabs: [], moreTabs: ["stream"] });
});

test("normal view keeps the saved personal navigation", () => {
  const layout = staffLayoutForView(
    { quickTabs: ["users"], moreTabs: ["absence"] },
    false,
    ["users", "absence", "help"],
    ["moderation"],
  );

  assert.deepEqual(layout, { quickTabs: ["users"], moreTabs: ["absence", "help"] });
});

test("caps the main navigation and keeps overflow areas available in more", () => {
  const layout = normalizeStaffLayout(
    {
      quickTabs: ["roster", "moderation", "absence", "users", "website", "tasks", "ban"],
      moreTabs: ["community"],
    },
    ["roster", "moderation", "absence", "users", "website", "tasks", "ban", "community"],
    [],
  );

  assert.equal(layout.quickTabs.length, MAX_STAFF_QUICK_TABS);
  assert.deepEqual(layout, {
    quickTabs: ["roster", "moderation", "absence", "users", "website"],
    moreTabs: ["community", "tasks", "ban"],
  });
});

test("does not allow more than five pinned areas", () => {
  const layout = {
    quickTabs: ["one", "two", "three", "four", "five"],
    moreTabs: ["six"],
  };

  assert.deepEqual(moveStaffLayoutTab(layout, "six", "quickTabs"), layout);
});

test("staff notification counts include unread updates and exclude resolved work", () => {
  const counts = countStaffNotifications({
    seen: { moderation: 100, absence: 100, help: 100, community: 100, tasks: 100 },
    username: "helper",
    role: "helper",
    now: 1_000,
    bans: {
      new: { ts: 200 },
      old: { ts: 90 },
      archived: { ts: 300, archived: true },
    },
    warnings: {
      active: { ts: 200, endsAt: 2_000 },
      expired: { ts: 300, endsAt: 900 },
    },
    absences: { current: { ts: 200 } },
    helpRequests: {
      new: { ts: 200 },
      archived: { ts: 300, archived: true },
    },
    communityReviews: {
      pending: { ts: 200 },
      approved: { ts: 300, status: "approved" },
    },
    communityImages: { pending: { ts: 200 } },
    tasks: {
      assigned: { ts: 200, assignee: "helper" },
      forAll: { ts: 300, scope: "all" },
      forOther: { ts: 300, assignee: "owner" },
      completed: { ts: 400, done: true },
    },
  });

  assert.deepEqual(counts, {
    moderation: 2,
    absence: 1,
    help: 1,
    community: 2,
    tasks: 2,
  });
  assert.equal(sumStaffNotifications(["tasks", "help"], counts), 3);
  assert.equal(sumStaffNotifications(["website", "settings"], counts), 0);
});

test("staff seen timestamps are validated and merged to the latest cross-device value", () => {
  assert.deepEqual(
    normalizeStaffSeen({
      moderation: 100,
      tasks: 200,
      help: "invalid",
      website: 300,
      community: Number.POSITIVE_INFINITY,
    }),
    { moderation: 100, tasks: 200 },
  );
  assert.deepEqual(
    mergeStaffSeen(
      { moderation: 100, help: 300 },
      { moderation: 200, community: 150 },
    ),
    { moderation: 200, help: 300, community: 150 },
  );
});
