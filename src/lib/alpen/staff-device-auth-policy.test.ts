import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { staffDeviceExpiryIsActive } from "./staff-device-auth-policy.ts";

describe("staff device trust expiration", () => {
  it("keeps a manual trust active when Firebase omits a null expiry", () => {
    const now = 1_800_000_000_000;
    assert.equal(staffDeviceExpiryIsActive(undefined, now), true);
    assert.equal(staffDeviceExpiryIsActive(null, now), true);
    assert.equal(staffDeviceExpiryIsActive(now + 1, now), true);
    assert.equal(staffDeviceExpiryIsActive(now, now), false);
    assert.equal(staffDeviceExpiryIsActive(now - 1, now), false);
  });
});
