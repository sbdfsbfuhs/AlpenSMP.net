import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldShowStaffDesignPreview, shouldShowStaffLiveDataPreview } from "./staff-preview.ts";

test("Vercel staff preview opens the design view unless login is explicitly requested", () => {
  const host = "alpensmp-preview-git-preview-team-panel-unslop-sbdfsbfuhs.vercel.app";

  assert.equal(shouldShowStaffDesignPreview(host, "", false), true);
  assert.equal(shouldShowStaffDesignPreview(host, "?login=1", false), false);
});

test("production hosts cannot open the unauthenticated design view", () => {
  assert.equal(shouldShowStaffDesignPreview("alpensmp.net", "?designPreview=1", false), false);
  assert.equal(
    shouldShowStaffDesignPreview("alpensmp-preview-git-example.attacker.invalid", "", false),
    false,
  );
});

test("local design previews require development mode and an explicit query flag", () => {
  assert.equal(shouldShowStaffDesignPreview("localhost", "?designPreview=1", true), true);
  assert.equal(shouldShowStaffDesignPreview("localhost", "", true), false);
  assert.equal(shouldShowStaffDesignPreview("localhost", "?designPreview=1", false), false);
});

test("live data preview is available only on the production host and requires its explicit mode", () => {
  assert.equal(shouldShowStaffLiveDataPreview("alpensmp.net", "?designPreview=live"), true);
  assert.equal(shouldShowStaffLiveDataPreview("alpensmp.net", "?designPreview=1"), false);
  assert.equal(shouldShowStaffLiveDataPreview("www.alpensmp.net", "?designPreview=live"), false);
  assert.equal(
    shouldShowStaffLiveDataPreview(
      "alpensmp-preview-git-preview-team-panel-unslop-sbdfsbfuhs.vercel.app",
      "?designPreview=live",
    ),
    false,
  );
  assert.equal(
    shouldShowStaffLiveDataPreview("alpensmp.net", "?designPreview=live&login=1"),
    false,
  );
});
