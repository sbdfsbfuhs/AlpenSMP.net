import assert from "node:assert/strict";
import test from "node:test";
import {
  canAccessStaffLog,
  canReadAbsence,
  filterBuilderAbsences,
  filterBuilderStaffLog,
  filterStaffActivityProfiles,
  isActiveStaffIdentity,
} from "../security-api/staff-policy.cjs";

const activeMapping = { username: "helper", role: "helper", disabled: false };
const activeProfile = {
  uid: "helper-uid",
  role: "helper",
  disabled: false,
  activityConsent: {
    version: "staff-activity-v3",
    acceptedAt: 1_800_000_000_000,
    minecraftName: "TestPlayer",
  },
};

test("staff authorization requires an active matching UID mapping and account profile", () => {
  assert.equal(isActiveStaffIdentity(activeMapping, activeProfile, "helper-uid"), true);
  assert.equal(
    isActiveStaffIdentity(
      activeMapping,
      {
        ...activeProfile,
        activityConsent: { ...activeProfile.activityConsent, version: "staff-activity-v2" },
      },
      "helper-uid",
    ),
    false,
  );
  assert.equal(
    isActiveStaffIdentity({ ...activeMapping, disabled: true }, activeProfile, "helper-uid"),
    false,
  );
  assert.equal(
    isActiveStaffIdentity(activeMapping, { ...activeProfile, disabled: true }, "helper-uid"),
    false,
  );
  assert.equal(
    isActiveStaffIdentity(activeMapping, { ...activeProfile, role: "owner" }, "helper-uid"),
    false,
  );
  assert.equal(
    isActiveStaffIdentity(activeMapping, { ...activeProfile, uid: "other-uid" }, "helper-uid"),
    false,
  );
  assert.equal(
    isActiveStaffIdentity(
      activeMapping,
      { ...activeProfile, activityConsent: undefined },
      "helper-uid",
    ),
    false,
  );
  assert.equal(
    isActiveStaffIdentity(
      activeMapping,
      {
        ...activeProfile,
        activityConsent: { ...activeProfile.activityConsent, minecraftName: "not valid" },
      },
      "helper-uid",
    ),
    false,
  );
  assert.equal(
    isActiveStaffIdentity({ ...activeMapping, username: "../owner" }, activeProfile, "helper-uid"),
    false,
  );
  assert.equal(isActiveStaffIdentity(activeMapping, null, "helper-uid"), false);
});

test("staff log access allows active staff to append but only owners and buildmanagers to read", () => {
  for (const role of ["owner", "admin", "helper", "supporter", "buildmanager", "builder", "streamer"]) {
    assert.equal(canAccessStaffLog("POST", role), true, `${role} can append`);
  }
  assert.equal(canAccessStaffLog("GET", "owner"), true);
  assert.equal(canAccessStaffLog("GET", "buildmanager"), true);
  for (const role of ["admin", "helper", "supporter", "builder", "streamer", "unknown"]) {
    assert.equal(canAccessStaffLog("GET", role), false, `${role} cannot read`);
    assert.equal(canAccessStaffLog("POST", role), role !== "unknown", `${role} append policy`);
  }
  assert.equal(canAccessStaffLog("DELETE", "owner"), false);
});

test("buildmanagers see all absences while builders only see their own", () => {
  assert.equal(canReadAbsence("buildmanager", "manager", "helper"), true);
  assert.equal(canReadAbsence("buildmanager", "manager", "builder"), true);
  assert.equal(canReadAbsence("builder", "builder", "builder"), true);
  assert.equal(canReadAbsence("builder", "builder", "other-builder"), false);
  assert.equal(canReadAbsence("builder", "builder", "helper"), false);
  const rows = {
    builderAction: { by: "builder", action: "Login" },
    managerCreatedBuilder: { by: "manager", target: "builder", action: "Account angelegt" },
    ownerAction: { by: "owner", action: "Rolle geändert", target: "admin" },
    malformed: null,
  };
  assert.deepEqual(filterBuilderStaffLog(rows, new Set(["builder"])), {
    builderAction: rows.builderAction,
    managerCreatedBuilder: rows.managerCreatedBuilder,
  });

  test("activity profiles are limited to the owner or a buildmanager and their builders", () => {
    const profiles = {
      owner: { role: "owner" },
      admin: { role: "admin" },
      manager: { role: "buildmanager" },
      builder: { role: "builder" },
      otherBuilder: { role: "builder" },
      pausedBuilder: { role: "builder", disabled: true },
    };
    assert.deepEqual(filterStaffActivityProfiles(profiles, "owner", "owner"), {
      owner: profiles.owner,
      admin: profiles.admin,
      manager: profiles.manager,
      builder: profiles.builder,
      otherBuilder: profiles.otherBuilder,
    });
    assert.deepEqual(filterStaffActivityProfiles(profiles, "buildmanager", "manager"), {
      manager: profiles.manager,
      builder: profiles.builder,
      otherBuilder: profiles.otherBuilder,
    });
    assert.deepEqual(filterStaffActivityProfiles(profiles, "buildmanager", "other"), {
      builder: profiles.builder,
      otherBuilder: profiles.otherBuilder,
    });
    assert.deepEqual(filterStaffActivityProfiles(profiles, "admin", "admin"), {});
  });
  assert.deepEqual(
    filterBuilderAbsences({
      builder: { by: "builder" },
      otherBuilder: { by: "other-builder" },
    }, new Set(["builder"])),
    { builder: { by: "builder" } },
  );
});
