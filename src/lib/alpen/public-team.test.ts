import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPublicTeamRoster,
  parsePublicTeamRoster,
  publicTeamMemberFromProfile,
} from "./public-team.ts";

const swissRedTeamId = "00000000-0000-4000-8000-000000000001";
const helperTeamId = "00000000-0000-4000-8000-000000000002";
const buildmanagerTeamId = "00000000-0000-4000-8000-000000000003";
const builderTeamId = "00000000-0000-4000-8000-000000000004";

test("public team roster includes active profiles with valid names and exposes only names and roles", () => {
  const roster = buildPublicTeamRoster(
    {
      swissred: { uid: "owner-uid", publicTeamId: swissRedTeamId, email: "private@example.test" },
      helper: { uid: "helper-uid", publicTeamId: helperTeamId },
      buildmanager: { uid: "buildmanager-uid", publicTeamId: buildmanagerTeamId },
      builder: { uid: "builder-uid", publicTeamId: builderTeamId },
      paused: { uid: "paused-uid", disabled: true },
      unlinked: { uid: "unlinked-uid" },
    },
    {
      swissred: { role: "owner", disabled: false },
      helper: { role: "helper", disabled: false },
      buildmanager: { role: "buildmanager", disabled: false },
      builder: { role: "builder", disabled: false },
      paused: { role: "admin", disabled: false },
      unlinked: { role: "supporter", disabled: false },
    },
    {
      swissred: { minecraftName: "SwissRed" },
      helper: { minecraftName: "HelperOne" },
      buildmanager: { minecraftName: "BuildmanagerOne" },
      builder: { minecraftName: "BuilderOne" },
      paused: { minecraftName: "PausedOne" },
      unlinked: null,
    },
  );

  assert.deepEqual(roster, {
    [swissRedTeamId]: { minecraftName: "SwissRed", role: "owner" },
    [helperTeamId]: { minecraftName: "HelperOne", role: "helper" },
    [buildmanagerTeamId]: { minecraftName: "BuildmanagerOne", role: "buildmanager" },
    [builderTeamId]: { minecraftName: "BuilderOne", role: "builder" },
  });
});

test("public team roster uses the Minecraft name from the staff account when chat profiles are stale or missing", () => {
  const roster = buildPublicTeamRoster(
    {
      missing: {
        uid: "missing-uid",
        publicTeamId: helperTeamId,
        activityConsent: { minecraftName: "CurrentName" },
      },
      stale: {
        uid: "stale-uid",
        publicTeamId: buildmanagerTeamId,
        activityConsent: { minecraftName: "UpdatedName" },
      },
    },
    {
      missing: { role: "helper", disabled: false },
      stale: { role: "buildmanager", disabled: false },
    },
    {
      missing: null,
      stale: { minecraftName: "OldName" },
    },
  );

  assert.deepEqual(roster, {
    [helperTeamId]: { minecraftName: "CurrentName", role: "helper" },
    [buildmanagerTeamId]: { minecraftName: "UpdatedName", role: "buildmanager" },
  });
});

test("public team member requires an active team role and a valid Minecraft name", () => {
  assert.equal(
    publicTeamMemberFromProfile({ role: "helper", disabled: false }, { minecraftName: "Player_1" })
      ?.minecraftName,
    "Player_1",
  );
  assert.equal(
    publicTeamMemberFromProfile(
      { role: "builder", disabled: false },
      { minecraftName: "Player_1" },
    )?.role,
    "builder",
  );
  assert.equal(
    publicTeamMemberFromProfile(
      { role: "buildmanager", disabled: false },
      { minecraftName: "Player_2" },
    )?.role,
    "buildmanager",
  );
  assert.equal(
    publicTeamMemberFromProfile({ role: "helper", disabled: true }, { minecraftName: "Player_1" }),
    null,
  );
  assert.equal(
    publicTeamMemberFromProfile(
      { role: "helper", disabled: false },
      { minecraftName: "Not Valid" },
    ),
    null,
  );
});

test("public team parser distinguishes an unsynced list and rejects unsafe or duplicated rows", () => {
  assert.deepEqual(parsePublicTeamRoster(null), { synced: false, members: [] });
  assert.deepEqual(
    parsePublicTeamRoster({
      "~synced": true,
      [helperTeamId]: { minecraftName: "HelperOne", role: "helper" },
      [swissRedTeamId]: { minecraftName: "SwissRed", role: "owner" },
    }),
    {
      synced: true,
      members: [
        { minecraftName: "SwissRed", role: "owner" },
        { minecraftName: "HelperOne", role: "helper" },
      ],
    },
  );
  assert.throws(
    () =>
      parsePublicTeamRoster({
        "~synced": true,
        [helperTeamId]: {
          minecraftName: "HelperOne",
          role: "helper",
          email: "private@example.test",
        },
      }),
    /ungültige Profildaten/,
  );
  assert.throws(
    () =>
      parsePublicTeamRoster({
        "~synced": true,
        [swissRedTeamId]: { minecraftName: "SwissRed", role: "owner" },
        [helperTeamId]: { minecraftName: "swissred", role: "helper" },
      }),
    /doppelten Minecraft-Namen/,
  );
});
