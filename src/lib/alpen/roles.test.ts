import assert from "node:assert/strict";
import test from "node:test";
import { can } from "./roles.ts";

test("admins and helpers can read the ban guide without edit access; supporters cannot", () => {
  for (const role of ["admin", "helper"] as const) {
    assert.equal(can(role, "banGuide"), true);
    assert.equal(can(role, "banGuideEdit"), false);
  }
  assert.equal(can("supporter", "banGuide"), false);
  assert.equal(can("supporter", "banGuideEdit"), false);
});

test("builder access is limited to absence calendar, account settings, and builder chat", () => {
  for (const area of ["absence", "settings", "chat", "builderChat"] as const) {
    assert.equal(can("builder", area), true);
  }
  for (const area of ["tasks", "roster", "roles", "guide", "search"] as const) {
    assert.equal(can("builder", area), false);
  }
});

test("buildmanager can manage Builder accounts and view scoped roster without wider staff areas", () => {
  for (const area of ["absence", "settings", "roles", "roster", "chat", "builderChat"] as const) {
    assert.equal(can("buildmanager", area), true);
  }
  for (const area of ["moderation", "tasks", "guide", "search", "website"] as const) {
    assert.equal(can("buildmanager", area), false);
  }
});

test("streamers can access their own account settings as well as their stream tools", () => {
  assert.equal(can("streamer", "stream"), true);
  assert.equal(can("streamer", "settings"), true);
  assert.equal(can("streamer", "roles"), false);
  assert.equal(can("streamer", "builderChat"), false);
});
