import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after, before } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { equalTo, get, orderByChild, query, ref, remove, set, update } from "firebase/database";

const projectId = "demo-alpensmp-security";
let environment;
const activityConsent = {
  version: "staff-activity-v3",
  acceptedAt: 1_800_000_000_000,
  minecraftName: "TestPlayer",
};
const ownerPublicTeamId = "00000000-0000-4000-8000-000000000001";
const helperPublicTeamId = "00000000-0000-4000-8000-000000000002";
const builderPublicTeamId = "00000000-0000-4000-8000-000000000003";
const buildmanagerPublicTeamId = "00000000-0000-4000-8000-000000000004";
const staffUids = [
  "owner-uid",
  "admin-uid",
  "helper-uid",
  "supporter-uid",
  "builder-uid",
  "buildmanager-uid",
  "builder-two-uid",
  "paused-owner-uid",
  "paused-helper-uid",
  "streamer-uid",
  "pending-uid",
  "first-owner-uid",
  "expired-owner-uid",
];

before(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    database: {
      host: "127.0.0.1",
      port: 9001,
      rules: await readFile(new URL("../firebase/database.rules.json", import.meta.url), "utf8"),
    },
  });
  await environment.clearDatabase();
  await environment.withSecurityRulesDisabled(async (context) => {
    await set(ref(context.database(), "/"), {
      staffByUid: {
        "owner-uid": { username: "owner", role: "owner", disabled: false, email: "owner@example.test" },
        "admin-uid": { username: "admin", role: "admin", disabled: false, email: "admin@example.test" },
        "helper-uid": { username: "helper", role: "helper", disabled: false, email: "helper@example.test" },
        "supporter-uid": { username: "supporter", role: "supporter", disabled: false, email: "supporter@example.test" },
        "builder-uid": { username: "builder", role: "builder", disabled: false, email: "builder@example.test" },
        "buildmanager-uid": { username: "buildmanager", role: "buildmanager", disabled: false, email: "buildmanager@example.test" },
        "builder-two-uid": { username: "buildertwo", role: "builder", disabled: false, email: "builder-two@example.test" },
        "paused-owner-uid": { username: "pausedowner", role: "owner", disabled: true, email: "paused@example.test" },
        "paused-helper-uid": { username: "pausedhelper", role: "helper", disabled: true, email: "paused-helper@example.test" },
        "streamer-uid": { username: "streamer", role: "streamer", disabled: false, email: "streamer@example.test" },
        "pending-uid": { username: "pending", role: "helper", disabled: false, email: "pending@example.test" },
        "first-owner-uid": { username: "firstowner", role: "owner", disabled: false, email: "first-owner@example.test" },
        "expired-owner-uid": { username: "expiredowner", role: "owner", disabled: false, email: "expired-owner@example.test" },
      },
      staffUsers: {
        owner: { uid: "owner-uid", role: "owner", disabled: false, email: "owner@example.test", activityConsent, publicTeamId: ownerPublicTeamId },
        admin: { uid: "admin-uid", role: "admin", disabled: false, email: "admin@example.test", activityConsent },
        helper: { uid: "helper-uid", role: "helper", disabled: false, email: "helper@example.test", activityConsent, publicTeamId: helperPublicTeamId },
        supporter: { uid: "supporter-uid", role: "supporter", disabled: false, email: "supporter@example.test", activityConsent },
        builder: { uid: "builder-uid", role: "builder", disabled: false, email: "builder@example.test", activityConsent },
        buildmanager: { uid: "buildmanager-uid", role: "buildmanager", disabled: false, email: "buildmanager@example.test", activityConsent },
        buildertwo: { uid: "builder-two-uid", role: "builder", disabled: false, email: "builder-two@example.test", activityConsent },
        pausedowner: { uid: "paused-owner-uid", role: "owner", disabled: true, email: "paused@example.test" },
        pausedhelper: { uid: "paused-helper-uid", role: "helper", disabled: true, email: "paused-helper@example.test" },
        streamer: { uid: "streamer-uid", role: "streamer", disabled: false, email: "streamer@example.test", activityConsent },
        pending: { uid: "pending-uid", role: "helper", disabled: false, email: "pending@example.test" },
        firstowner: { uid: "first-owner-uid", role: "owner", disabled: false, email: "first-owner@example.test" },
        expiredowner: { uid: "expired-owner-uid", role: "owner", disabled: false, ownerUntil: 1, email: "expired-owner@example.test" },
      },
      staffSecurityDevices: Object.fromEntries(staffUids.map((uid) => [
        uid,
        {
          [`trusted-${uid}`]: {
            deviceId: `trusted-${uid}`,
            label: "Testgerät",
            createdAt: Date.now(),
            lastSeenAt: Date.now(),
            expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
            revokedAt: null,
          },
        },
      ])),
      minecraftKnownPlayers: { TestPlayer: true, OtherPlayer: true },
      banGuide: {
        theft: { offense: "Diebstahl", duration: "1 Tag" },
      },
      staffDirectory: {
        owner: { role: "owner", disabled: false, lateDays: 3 },
        admin: { role: "admin", disabled: false, lateDays: 3 },
        helper: { role: "helper", disabled: false, lateDays: 3 },
        builder: { role: "builder", disabled: false, lateDays: 3 },
        buildertwo: { role: "builder", disabled: false, lateDays: 3 },
        buildmanager: { role: "buildmanager", disabled: false, lateDays: 3 },
      },
      staffChatProfiles: {
        owner: { displayName: "Owner", profileColor: "#e1062c", minecraftName: "TestPlayer" },
        helper: { displayName: "Helper", profileColor: "#14b8a6", minecraftName: "TestPlayer" },
      },
      publicTeamRoster: {
        "~synced": true,
        [ownerPublicTeamId]: { minecraftName: "TestPlayer", role: "owner" },
      },
      staffOpen: {
        owner: { open: true, role: "owner" },
        helper: { open: true, role: "owner" },
      },
      staffGate: {
        owner: { open: true },
        helper: { open: true },
        builder: { open: true },
        buildertwo: { open: true },
      },
      staffLog: {},
      presence: {
        admin: { lastSeen: 200 },
        builder: { lastSeen: 100 },
        buildertwo: { lastSeen: 110 },
      },
      absences: {
        "builder-leave": { by: "builder", from: "2026-12-20", until: "2026-12-22", reason: "Test" },
        "buildertwo-leave": { by: "buildertwo", from: "2026-12-20", until: "2026-12-22", reason: "Test" },
        "helper-leave": { by: "helper", from: "2026-12-20", until: "2026-12-22", reason: "Test" },
      },
    });
  });
});

after(async () => {
  await environment?.cleanup();
});

function db(uid, emailVerified = true, email = `${uid}@example.test`, staffDeviceId = `trusted-${uid}`) {
  const claims = { email, email_verified: emailVerified };
  if (staffDeviceId) claims.staffDeviceId = staffDeviceId;
  return environment.authenticatedContext(uid, claims).database();
}

test("staff directories reveal only the sanitized directory to active non-owner staff", async () => {
  const helper = db("helper-uid");
  const directory = await assertSucceeds(get(ref(helper, "staffDirectory")));
  assert.equal(directory.child("helper/email").exists(), false);
  await assertSucceeds(get(ref(helper, "staffUsers/helper")));
  await assertSucceeds(update(ref(helper, "staffUsers/helper"), { lastLogin: 123 }));
  await assertFails(update(ref(helper, "staffUsers/helper"), { disabled: true }));
  await assertFails(update(ref(helper, "staffUsers/helper"), { role: "owner" }));
  await assertFails(update(ref(helper, "staffByUid/helper-uid"), { lastLogin: 123 }));
  await assertFails(get(ref(helper, "staffUsers")));
  await assertFails(get(ref(helper, "staffUsers/owner")));
  await assertFails(get(ref(helper, "staffByUid")));
  await assertFails(get(ref(helper, "staffByUid/owner-uid")));
  await assertFails(get(ref(helper, "staffGate/owner")));
  await assertFails(get(ref(helper, "staffOpen/owner")));
  await assertSucceeds(update(ref(helper, "staffDirectory/helper"), { profileColor: "#0ea5e9" }));
  await assertFails(update(ref(helper, "staffDirectory/helper"), { profileColor: "#ffffff" }));

  const supporter = db("supporter-uid");
  const supporterDirectory = await assertSucceeds(get(ref(supporter, "staffDirectory")));
  assert.equal(supporterDirectory.child("supporter/email").exists(), false);
  await assertSucceeds(get(ref(supporter, "presence")));
  await assertSucceeds(set(ref(supporter, "presence/supporter"), { online: true, lastSeen: 200 }));

  const owner = db("owner-uid");
  await assertSucceeds(get(ref(owner, "staffUsers")));
  await assertSucceeds(get(ref(owner, "staffByUid")));
  await assertSucceeds(get(ref(owner, "staffGate/owner")));
  await assertFails(get(ref(owner, "staffOpen/owner")));
  await assertFails(get(ref(environment.unauthenticatedContext().database(), "staffDirectory")));
});

test("chat profiles are visible to active staff and editable only by their owner", async () => {
  const owner = db("owner-uid");
  const helper = db("helper-uid");
  const profile = {
    displayName: "Owner",
    profileColor: "#3b82f6",
    avatarData: "data:image/jpeg;base64,abc=",
    minecraftName: "TestPlayer",
  };
  await assertSucceeds(set(ref(owner, "staffChatProfiles/owner"), profile));
  await assertSucceeds(get(ref(helper, "staffChatProfiles/owner")));
  await assertSucceeds(get(ref(db("builder-uid"), "staffChatProfiles/owner")));
  await assertFails(get(ref(helper, "staffChatProfiles")));
  await assertSucceeds(set(ref(helper, "staffChatProfiles/helper"), {
    displayName: null,
    profileColor: "#14b8a6",
  }));
  await assertFails(set(ref(helper, "staffChatProfiles/owner"), profile));
  await assertFails(set(ref(helper, "staffChatProfiles/helper"), {
    profileColor: "#ffffff",
  }));
  await assertFails(set(ref(helper, "staffChatProfiles/helper"), {
    displayName: "Team Helfer",
    profileColor: "#14b8a6",
    minecraftName: "OtherPlayer",
  }));
  await assertSucceeds(update(ref(helper, "staffUsers/helper/activityConsent"), {
    minecraftName: "OtherPlayer",
  }));
  await assertSucceeds(update(ref(helper, "staffDirectory/helper"), {
    displayName: "Helper",
    profileColor: "#14b8a6",
  }));
  await assertSucceeds(update(ref(helper, "staffChatProfiles/helper"), {
    displayName: "Helper",
    profileColor: "#14b8a6",
    minecraftName: "OtherPlayer",
  }));
  assert.equal(
    (await get(ref(helper, "staffChatProfiles/helper/minecraftName"))).val(),
    "OtherPlayer",
  );
  await assertFails(update(ref(helper, "staffChatProfiles/helper"), {
    minecraftName: "TestPlayer",
  }));
  await assertFails(update(ref(helper, "staffUsers/helper/activityConsent"), {
    minecraftName: "UnknownPlayer",
  }));
  await assertFails(update(ref(helper, "staffUsers/owner/activityConsent"), {
    minecraftName: "OtherPlayer",
  }));
  await assertFails(set(
    ref(helper, "staffChatProfiles/helper/avatarData"),
    `data:image/jpeg;base64,${"A".repeat(40_000)}`,
  ));
  await assertFails(set(
    ref(helper, "staffChatProfiles/helper/avatarData"),
    "data:image/png;base64,abc=",
  ));
  await assertFails(get(ref(db("paused-helper-uid", false, "paused-helper@example.test"), "staffChatProfiles/owner")));
  await assertFails(get(ref(environment.unauthenticatedContext().database(), "staffChatProfiles/owner")));
});

test("public team roster reveals only approved fields and restricts writes to owners or the member", async () => {
  const anonymous = environment.unauthenticatedContext().database();
  const publicRoster = await assertSucceeds(get(ref(anonymous, "publicTeamRoster")));
  assert.deepEqual(publicRoster.val(), {
    "~synced": true,
    [ownerPublicTeamId]: { minecraftName: "TestPlayer", role: "owner" },
  });
  await assertFails(get(ref(anonymous, "staffUsers")));

  const helper = db("helper-uid");
  await assertSucceeds(update(ref(helper, "staffUsers/helper"), {
    publicTeamId: helperPublicTeamId,
  }));
  await assertFails(update(ref(helper, "staffUsers/helper"), {
    publicTeamId: "00000000-0000-4000-8000-000000000003",
  }));
  await assertFails(update(ref(helper, "staffUsers/owner"), {
    publicTeamId: helperPublicTeamId,
  }));
  await assertSucceeds(set(ref(helper, `publicTeamRoster/${helperPublicTeamId}`), {
    minecraftName: "OtherPlayer",
    role: "helper",
  }));
  await assertFails(set(ref(helper, `publicTeamRoster/${helperPublicTeamId}`), {
    minecraftName: "OtherPlayer",
    role: "owner",
  }));
  await assertFails(set(ref(helper, `publicTeamRoster/${helperPublicTeamId}`), {
    minecraftName: "OtherPlayer",
    role: "helper",
    email: "private@example.test",
  }));
  await assertFails(set(ref(helper, `publicTeamRoster/${ownerPublicTeamId}`), {
    minecraftName: "TestPlayer",
    role: "owner",
  }));

  const owner = db("owner-uid");
  await assertSucceeds(set(ref(owner, "publicTeamRoster"), {
    "~synced": true,
    [ownerPublicTeamId]: { minecraftName: "TestPlayer", role: "owner" },
    [helperPublicTeamId]: { minecraftName: "OtherPlayer", role: "helper" },
    [builderPublicTeamId]: { minecraftName: "BuilderOne", role: "builder" },
    [buildmanagerPublicTeamId]: { minecraftName: "ManagerOne", role: "buildmanager" },
  }));
  await assertFails(set(ref(owner, "publicTeamRoster"), {
    "~synced": true,
    [ownerPublicTeamId]: { minecraftName: "TestPlayer", role: "moderator" },
  }));
  await assertFails(set(ref(owner, "publicTeamRoster"), {
    "~synced": true,
    [ownerPublicTeamId]: { minecraftName: "TestPlayer", role: "owner", email: "private@example.test" },
  }));
});

test("unverified accounts can read only their own active setup records", async () => {
  const unverified = db("helper-uid", false, undefined, null);
  await assertSucceeds(get(ref(unverified, "staffUsers/helper")));
  await assertSucceeds(get(ref(unverified, "staffByUid/helper-uid")));
  await assertFails(get(ref(unverified, "staffUsers/admin")));
  await assertFails(get(ref(unverified, "staffByUid/admin-uid")));
  await assertFails(get(ref(unverified, "tickets")));
  await assertFails(get(ref(unverified, "staffDirectory/helper")));
  await assertFails(set(ref(unverified, "presence/helper"), { online: true }));

  const internalEmail = db("helper-uid", true, "helper@staff.alpensmp.net");
  await assertSucceeds(get(ref(internalEmail, "staffUsers/helper")));
  await assertSucceeds(get(ref(internalEmail, "staffByUid/helper-uid")));
  await assertFails(get(ref(internalEmail, "staffUsers/admin")));
  await assertFails(get(ref(internalEmail, "tickets")));

  const paused = db("paused-helper-uid", false, "paused-helper@example.test");
  await assertFails(get(ref(paused, "staffUsers/pausedhelper")));
  await assertFails(get(ref(paused, "staffByUid/paused-helper-uid")));
});

test("staff data requires a valid, unexpired, non-revoked trusted-device claim", async () => {
  const withoutDevice = db("helper-uid", true, "helper@example.test", null);
  await assertFails(get(ref(withoutDevice, "staffDirectory")));
  await assertFails(get(ref(withoutDevice, "tickets")));
  await assertFails(set(ref(withoutDevice, "presence/helper"), { online: true }));
  await assertSucceeds(get(ref(withoutDevice, "staffUsers/helper")));

  await environment.withSecurityRulesDisabled(async (context) => {
    await set(ref(context.database(), "staffSecurityDevices/helper-uid/expired-device"), {
      deviceId: "expired-device",
      label: "Abgelaufen",
      createdAt: 1,
      lastSeenAt: 1,
      expiresAt: 1,
      revokedAt: null,
    });
    await set(ref(context.database(), "staffSecurityDevices/helper-uid/revoked-device"), {
      deviceId: "revoked-device",
      label: "Widerrufen",
      createdAt: 1,
      lastSeenAt: 1,
      expiresAt: null,
      revokedAt: Date.now(),
    });
  });

  for (const deviceId of ["expired-device", "revoked-device"]) {
    const untrusted = db("helper-uid", true, "helper@example.test", deviceId);
    await assertFails(get(ref(untrusted, "staffDirectory")));
    await assertFails(get(ref(untrusted, "tickets")));
    await assertFails(set(ref(untrusted, "presence/helper"), { online: true }));
  }
});

test("active helpers and admins can read the ban guide but cannot edit it", async () => {
  const expected = { theft: { offense: "Diebstahl", duration: "1 Tag" } };

  for (const uid of ["helper-uid", "admin-uid"]) {
    const staff = db(uid);
    assert.deepEqual((await assertSucceeds(get(ref(staff, "banGuide")))).val(), expected);
    await assertFails(set(ref(staff, "banGuide/theft"), {
      offense: "Anderer Eintrag",
      duration: "1 Tag",
    }));
  }

  for (const uid of [
    "owner-uid",
    "supporter-uid",
    "builder-uid",
    "buildmanager-uid",
    "streamer-uid",
    "pending-uid",
    "paused-helper-uid",
  ]) {
    await assertFails(get(ref(db(uid), "banGuide")));
  }

  await assertFails(get(ref(db("admin-uid", false), "banGuide")));
  await assertFails(get(ref(db("admin-uid", true, "admin@staff.alpensmp.net"), "banGuide")));
  await assertFails(get(ref(environment.unauthenticatedContext().database(), "banGuide")));
});

test("staff can update only their own mapped email to their verified auth email", async () => {
  const helper = db("helper-uid", true, "new-helper@example.test");
  await assertSucceeds(set(ref(helper, "staffByUid/helper-uid/email"), "new-helper@example.test"));
  await assertFails(set(ref(helper, "staffByUid/helper-uid/email"), "someone-else@example.test"));
  await assertFails(set(ref(helper, "staffByUid/admin-uid/email"), "new-helper@example.test"));
  await assertFails(update(ref(helper, "staffByUid/helper-uid"), {
    email: "new-helper@example.test",
    role: "owner",
  }));
  await assertFails(
    set(ref(db("helper-uid", false, "new-helper@example.test"), "staffByUid/helper-uid/email"), "new-helper@example.test"),
  );
});

test("paused accounts cannot read staff data or regain access through alternate paths", async () => {
  for (const [uid, username] of [
    ["paused-owner-uid", "pausedowner"],
    ["paused-helper-uid", "pausedhelper"],
  ]) {
    const paused = db(uid);
    await assertFails(get(ref(paused, "staffUsers")));
    await assertFails(get(ref(paused, `staffUsers/${username}`)));
    await assertFails(get(ref(paused, "staffByUid")));
    await assertFails(get(ref(paused, `${"staffByUid"}/${uid}`)));
    await assertFails(get(ref(paused, "staffDirectory")));
    await assertFails(get(ref(paused, "tickets")));
  }

  const pausedOwner = db("paused-owner-uid");
  await assertFails(
    update(ref(pausedOwner, "staffUsers/pausedowner"), { disabled: false, role: "owner" }),
  );
  await assertFails(
    update(ref(pausedOwner, "staffByUid/paused-owner-uid"), { disabled: false, role: "owner" }),
  );
  await assertFails(set(ref(pausedOwner, "staffGate/pausedowner"), { open: true }));
  await assertFails(set(ref(pausedOwner, "staffOpen/pausedowner"), { open: true, role: "owner" }));

  const helper = db("helper-uid");
  await assertFails(
    update(ref(helper, "staffByUid/helper-uid"), { role: "owner", username: "owner" }),
  );
  await assertFails(
    update(ref(helper, "staffUsers/helper"), { role: "owner", disabled: false }),
  );
  await assertFails(set(ref(helper, "staffOpen/helper"), { open: true, role: "owner" }));
});

test("staff data stays blocked until the account records valid activity consent", async () => {
  const pending = db("pending-uid");
  const owner = db("owner-uid");
  const helper = db("helper-uid");
  const firstOwner = db("first-owner-uid");
  const expiredOwner = db("expired-owner-uid");
  const pausedOwner = db("paused-owner-uid");
  const unauthenticated = environment.unauthenticatedContext().database();
  await assertSucceeds(get(ref(pending, "staffUsers/pending")));
  await assertFails(get(ref(pending, "staffDirectory")));
  await assertFails(get(ref(pending, "presence")));
  await assertFails(get(ref(pending, "staffLog")));

  await assertFails(
    set(ref(pending, "staffUsers/pending/activityConsent"), {
      version: "wrong-version",
      acceptedAt: 1_800_000_000_000,
      minecraftName: "TestPlayer",
    }),
  );
  await assertFails(
    set(ref(pending, "staffUsers/pending/activityConsent"), {
      ...activityConsent,
      version: "staff-activity-v2",
    }),
  );
  await assertFails(
    set(ref(pending, "staffUsers/pending/activityConsent"), {
      ...activityConsent,
      minecraftName: "NeverJoined",
    }),
  );
  await assertFails(
    set(ref(pending, "staffUsers/pending/activityConsent/minecraftName"), "NeverJoined"),
  );
  await assertFails(get(ref(helper, "minecraftKnownPlayers")));
  await assertFails(get(ref(helper, "minecraftKnownPlayers/TestPlayer")));
  await assertFails(get(ref(helper, "minecraftKnownPlayers/NeverJoined")));
  await assertFails(set(ref(helper, "minecraftKnownPlayers/InjectedName"), true));
  await assertFails(get(ref(unauthenticated, "minecraftKnownPlayers")));
  await assertFails(set(ref(unauthenticated, "minecraftKnownPlayers/InjectedName"), true));
  await assertSucceeds(get(ref(owner, "minecraftKnownPlayers")));
  await assertSucceeds(set(ref(owner, "minecraftKnownPlayers/JustJoined"), true));
  await assertSucceeds(set(ref(firstOwner, "minecraftKnownPlayers/FirstLoginPlayer"), true));
  await assertFails(set(ref(expiredOwner, "minecraftKnownPlayers/ExpiredOwnerName"), true));
  await assertFails(get(ref(pausedOwner, "minecraftKnownPlayers")));
  await assertFails(set(ref(pausedOwner, "minecraftKnownPlayers/PausedOwnerName"), true));
  await assertSucceeds(
    set(ref(pending, "staffUsers/pending/activityConsent"), activityConsent),
  );
  await assertSucceeds(get(ref(pending, "staffDirectory")));
  await assertSucceeds(get(ref(pending, "presence")));
  await assertSucceeds(remove(ref(pending, "staffUsers/pending/activityConsent")));
  await assertFails(get(ref(pending, "staffDirectory")));
  await assertFails(get(ref(pending, "presence")));
  await assertFails(remove(ref(pending, "staffUsers/owner/activityConsent")));
});

test("only an active owner can maintain staff accounts and the sanitized directory", async () => {
  const owner = db("owner-uid");
  await assertSucceeds(update(ref(owner, "staffUsers/helper"), { role: "admin" }));
  await assertSucceeds(update(ref(owner, "staffByUid/helper-uid"), { role: "admin" }));
  await assertSucceeds(
    set(ref(owner, "staffDirectory/helper"), { role: "admin", disabled: false, lateDays: 4 }),
  );
  await assertSucceeds(remove(ref(owner, "staffDirectory/helper")));
  await assertSucceeds(
    set(ref(owner, "staffDirectory/helper"), { role: "admin", disabled: false, lateDays: 4 }),
  );
  await assertFails(
    set(ref(owner, "staffDirectory/leak"), {
      role: "helper",
      disabled: false,
      lateDays: 3,
      email: "private@example.test",
    }),
  );

  const admin = db("admin-uid");
  await assertFails(update(ref(admin, "staffUsers/helper"), { role: "admin" }));
  await assertFails(
    set(ref(admin, "staffDirectory/helper"), { role: "admin", disabled: false, lateDays: 4 }),
  );
  await assertFails(remove(ref(admin, "staffDirectory/helper")));
});

test("staff read markers persist on the authenticated account and stay private", async () => {
  const helper = db("helper-uid");
  const readAt = 1_800_000_000_000;

  await assertSucceeds(set(
    ref(helper, "staffUsers/helper/teamCenterSeen/help"),
    readAt,
  ));
  const ownState = await assertSucceeds(get(
    ref(helper, "staffUsers/helper/teamCenterSeen"),
  ));
  assert.equal(ownState.child("help").val(), readAt);

  await assertFails(get(ref(helper, "staffUsers/builder/teamCenterSeen")));
  await assertFails(set(
    ref(helper, "staffUsers/builder/teamCenterSeen/help"),
    readAt,
  ));
});

test("owners can read absences and buildmanagers can query only active builder absences", async () => {
  const ownerAbsences = await assertSucceeds(get(ref(db("owner-uid"), "absences")));
  assert.equal(ownerAbsences.child("helper-leave/by").val(), "helper");

  await assertFails(get(ref(db("helper-uid"), "absences")));
  await assertFails(get(ref(db("owner-uid", false), "absences")));
  await assertFails(get(ref(db("owner-uid", true, "owner@staff.alpensmp.net"), "absences")));
  await assertFails(get(ref(db("pending-uid"), "absences")));
  await assertFails(get(ref(db("paused-owner-uid"), "absences")));
  await assertFails(get(ref(db("expired-owner-uid"), "absences")));
  await assertFails(get(ref(environment.unauthenticatedContext().database(), "absences")));
  await assertFails(set(ref(db("owner-uid"), "absences/forged"), {
    by: "owner",
    from: "2026-12-20",
    until: "2026-12-22",
    reason: "Test",
  }));

  const manager = db("buildmanager-uid");
  const builderAbsences = await assertSucceeds(get(query(
    ref(manager, "absences"),
    orderByChild("by"),
    equalTo("builder"),
  )));
  assert.deepEqual(Object.keys(builderAbsences.val()).sort(), ["builder-leave"]);
  await assertSucceeds(get(query(
    ref(manager, "absences"),
    orderByChild("by"),
    equalTo("buildertwo"),
  )));
  await assertFails(get(ref(manager, "absences")));
  await assertFails(get(ref(manager, "absences/builder-leave")));
  await assertFails(get(query(
    ref(manager, "absences"),
    orderByChild("from"),
    equalTo("builder"),
  )));
  await assertFails(get(query(
    ref(manager, "absences"),
    orderByChild("by"),
    equalTo("helper"),
  )));
  await assertFails(set(ref(manager, "absences/forged"), {
    by: "builder",
    from: "2026-12-20",
    until: "2026-12-22",
    reason: "Test",
  }));
});

test("buildmanager access is limited to queried Builder accounts and Builder management", async () => {
  const manager = db("buildmanager-uid");
  const builderQuery = query(ref(manager, "staffUsers"), orderByChild("role"), equalTo("builder"));
  const builderUsers = await assertSucceeds(get(builderQuery));
  assert.deepEqual(Object.keys(builderUsers.val()).sort(), ["builder", "buildertwo"]);
  assert.equal(builderUsers.child("builder/email").val(), "builder@example.test");
  const builderMappings = await assertSucceeds(get(
    query(ref(manager, "staffByUid"), orderByChild("role"), equalTo("builder")),
  ));
  assert.deepEqual(Object.keys(builderMappings.val()).sort(), ["builder-two-uid", "builder-uid"]);
  await assertFails(get(ref(manager, "staffLog")));
  await assertFails(get(ref(manager, "staffUsers")));
  await assertFails(get(ref(manager, "staffUsers/admin")));
  await assertFails(get(ref(manager, "staffUsers/owner")));
  await assertSucceeds(get(ref(manager, "staffUsers/builder")));
  await assertSucceeds(get(ref(manager, "staffByUid/builder-uid")));
  await assertFails(get(ref(manager, "staffByUid/admin-uid")));
  await assertFails(get(ref(manager, "staffByUid")));
  await assertFails(get(ref(manager, "staffGate/builder")));
  await assertSucceeds(remove(ref(manager, "staffGate/builder")));
  await assertFails(set(ref(manager, "staffGate/builder"), { open: true }));
  await assertFails(remove(ref(manager, "staffGate/admin")));

  const builderDirectoryQuery = query(
    ref(manager, "staffDirectory"),
    orderByChild("role"),
    equalTo("builder"),
  );
  const directory = await assertSucceeds(get(builderDirectoryQuery));
  assert.deepEqual(Object.keys(directory.val()).sort(), ["builder", "buildertwo"]);
  await assertFails(get(ref(manager, "staffDirectory")));
  await assertSucceeds(get(ref(manager, "staffDirectory/builder")));
  await assertFails(get(ref(manager, "staffDirectory/admin")));

  await assertSucceeds(update(ref(manager, "staffUsers/builder"), { email: "updated@example.test" }));
  await assertFails(update(ref(manager, "staffUsers/builder"), { role: "admin" }));
  await assertFails(update(ref(manager, "staffUsers/builder"), {
    activityConsent: { ...activityConsent, acceptedAt: 1_800_000_000_001 },
  }));
  const builder = db("builder-uid");
  await assertSucceeds(set(ref(builder, "staffUsers/builder/worldActivityConsent"), {
    version: "staff-world-time-v1",
    acceptedAt: 1_800_000_000_001,
  }));
  await assertFails(set(ref(builder, "staffUsers/builder/worldActivityConsent"), {
    version: "staff-world-time-v2",
    acceptedAt: 1_800_000_000_002,
  }));
  await assertSucceeds(remove(ref(builder, "staffUsers/builder/worldActivityConsent")));
  await assertSucceeds(update(ref(manager, "staffUsers/builder"), { email: "builder@example.test" }));
  await assertFails(update(ref(manager, "staffUsers/buildertwo"), {
    worldActivityConsent: {
      version: "staff-world-time-v1",
      acceptedAt: 1_800_000_000_003,
    },
  }));
  await assertFails(update(ref(manager, "staffUsers/admin"), { disabled: true }));
  await assertSucceeds(update(ref(manager, "staffByUid/builder-uid"), { email: "updated@example.test" }));
  await assertFails(update(ref(manager, "staffByUid/builder-uid"), { role: "admin" }));
  await assertSucceeds(update(ref(manager, "staffDirectory/builder"), { disabled: true }));
  await assertFails(remove(ref(manager, "staffDirectory/builder")));
  await assertFails(remove(ref(manager, "staffDirectory/admin")));
  await assertFails(update(ref(manager, "staffDirectory/admin"), { disabled: true }));

  await assertSucceeds(set(ref(manager, "staffByUid/newbuilder-uid"), {
    username: "newbuilder",
    email: "newbuilder@example.test",
    role: "builder",
    disabled: false,
  }));
  await assertSucceeds(set(ref(manager, "staffUsers/newbuilder"), {
    uid: "newbuilder-uid",
    email: "newbuilder@example.test",
    role: "builder",
    disabled: false,
  }));
  await assertFails(set(ref(manager, "staffUsers/forgedconsent"), {
    uid: "forgedconsent-uid",
    email: "forgedconsent@example.test",
    role: "builder",
    disabled: false,
    worldActivityConsent: {
      version: "staff-world-time-v1",
      acceptedAt: 1_800_000_000_004,
    },
  }));
  await assertSucceeds(set(ref(manager, "staffDirectory/newbuilder"), {
    role: "builder",
    disabled: false,
    lateDays: 3,
  }));
  await assertSucceeds(set(ref(manager, "staffDirectory/newbuilder"), {
    role: "builder",
    disabled: true,
    lateDays: 3,
  }));
  await assertSucceeds(update(ref(manager, "staffByUid/newbuilder-uid"), {
    disabled: true,
    removed: true,
  }));
  await assertSucceeds(remove(ref(manager, "staffUsers/newbuilder")));
  await assertFails(set(ref(manager, "staffUsers/escalated"), {
    uid: "escalated-uid",
    email: "escalated@example.test",
    role: "admin",
    disabled: false,
  }));
  await assertSucceeds(update(ref(manager, "staffDirectory/buildertwo"), { disabled: true }));
  await assertSucceeds(remove(ref(manager, "staffGate/buildertwo")));
  await assertSucceeds(update(ref(manager, "staffByUid/builder-two-uid"), { disabled: true, removed: true }));
  await assertSucceeds(remove(ref(manager, "staffUsers/buildertwo")));
  await environment.withSecurityRulesDisabled(async (context) => {
    await remove(ref(context.database(), "staffByUid/newbuilder-uid"));
    await remove(ref(context.database(), "staffUsers/newbuilder"));
    await remove(ref(context.database(), "staffDirectory/newbuilder"));
    await update(ref(context.database(), "staffUsers/builder"), { email: "builder@example.test" });
    await update(ref(context.database(), "staffByUid/builder-uid"), { email: "builder@example.test" });
    await update(ref(context.database(), "staffDirectory/builder"), { disabled: false });
    await set(ref(context.database(), "staffUsers/buildertwo"), {
      uid: "builder-two-uid",
      email: "builder-two@example.test",
      role: "builder",
      disabled: false,
      activityConsent,
    });
    await set(ref(context.database(), "staffByUid/builder-two-uid"), {
      username: "buildertwo",
      role: "builder",
      disabled: false,
      email: "builder-two@example.test",
    });
    await set(ref(context.database(), "staffDirectory/buildertwo"), {
      role: "builder",
      disabled: false,
      lateDays: 3,
    });
    await set(ref(context.database(), "staffGate/buildertwo"), { open: true });
    await update(ref(context.database(), "staffUsers/buildmanager"), { role: "builder" });
  });
  await assertFails(get(builderQuery));
  await environment.withSecurityRulesDisabled(async (context) => {
    await update(ref(context.database(), "staffUsers/buildmanager"), { role: "buildmanager" });
  });
});

test("owner bootstrap is limited to a pre-provisioned active owner identity", async () => {
  const originalOwner = {
    uid: "owner-uid",
    role: "owner",
    disabled: false,
    email: "owner@example.test",
    activityConsent,
  };
  await environment.withSecurityRulesDisabled(async (context) => {
    await set(
      ref(context.database(), "staffSecurityDevices/bootstrap-owner-uid/trusted-bootstrap-owner-uid"),
      {
        deviceId: "trusted-bootstrap-owner-uid",
        label: "Testgerät",
        createdAt: Date.now(),
        lastSeenAt: Date.now(),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
        revokedAt: null,
      },
    );
    await set(ref(context.database(), "staffUsers/owner"), {
      ...originalOwner,
      uid: "bootstrap-owner-uid",
      mustChangePw: false,
    });
    await set(ref(context.database(), "staffByUid/bootstrap-owner-uid"), null);
  });

  const bootstrapOwner = environment
    .authenticatedContext("bootstrap-owner-uid", {
      email: "owner@example.test",
      email_verified: true,
      staffDeviceId: "trusted-bootstrap-owner-uid",
    })
    .database();
  await assertSucceeds(get(ref(bootstrapOwner, "staffUsers/owner")));
  await assertFails(get(ref(bootstrapOwner, "staffByUid/bootstrap-owner-uid")));
  await assertSucceeds(
    set(ref(bootstrapOwner, "staffByUid/bootstrap-owner-uid"), {
      username: "owner",
      email: "owner@example.test",
      role: "owner",
      disabled: false,
    }),
  );
  await assertFails(
    set(ref(db("unprovisioned-uid"), "staffByUid/unprovisioned-uid"), {
      username: "owner",
      email: "owner@example.test",
      role: "owner",
      disabled: false,
    }),
  );

  await environment.withSecurityRulesDisabled(async (context) => {
    await set(ref(context.database(), "staffUsers/owner"), {
      ...originalOwner,
      uid: "paused-bootstrap-uid",
      disabled: true,
    });
    await set(ref(context.database(), "staffByUid/paused-bootstrap-uid"), null);
  });
  const pausedBootstrap = environment
    .authenticatedContext("paused-bootstrap-uid", {
      email: "owner@example.test",
      email_verified: true,
    })
    .database();
  await assertFails(get(ref(pausedBootstrap, "staffUsers/owner")));
  await assertFails(
    set(ref(pausedBootstrap, "staffByUid/paused-bootstrap-uid"), {
      username: "owner",
      email: "owner@example.test",
      role: "owner",
      disabled: false,
    }),
  );

  await environment.withSecurityRulesDisabled(async (context) => {
    await set(ref(context.database(), "staffUsers/owner"), {
      ...originalOwner,
      mustChangePw: false,
    });
    await set(ref(context.database(), "staffByUid/bootstrap-owner-uid"), null);
  });
});

test("presence is writable only by the staff member whose username owns the record", async () => {
  const helper = db("helper-uid");
  await assertSucceeds(set(ref(helper, "presence/helper"), { lastSeen: 100, writingAt: 101 }));
  await assertFails(set(ref(helper, "presence/owner"), { lastSeen: 100 }));
  await assertFails(set(ref(helper, "presence/pausedowner"), { lastSeen: 100 }));

  const owner = db("owner-uid");
  await assertSucceeds(set(ref(owner, "presence/owner"), { lastSeen: 200 }));
  await assertFails(set(ref(owner, "presence/helper"), { lastSeen: 200 }));
  const manager = db("buildmanager-uid");
  await assertFails(get(ref(manager, "presence")));
  assert.equal((await assertSucceeds(get(ref(manager, "presence/builder")))).child("lastSeen").val(), 100);
  await assertFails(get(ref(manager, "presence/admin")));
});

test("staff can change only their own public profile fields", async () => {
  const helper = db("helper-uid");
  await assertSucceeds(
    update(ref(helper, "staffDirectory/helper"), {
      displayName: "Team Helfer",
      profileColor: "#3b82f6",
    }),
  );
  await assertFails(
    update(ref(helper, "staffDirectory/helper"), {
      role: "owner",
    }),
  );
  await assertFails(
    update(ref(helper, "staffDirectory/owner"), {
      displayName: "Fremdes Profil",
    }),
  );
  await assertFails(
    update(ref(helper, "staffDirectory/helper"), {
      profileColor: "javascript:alert(1)",
    }),
  );
  await assertFails(
    update(ref(db("paused-helper-uid"), "staffDirectory/pausedhelper"), {
      displayName: "Pausiert",
    }),
  );
});

test("staff chat authors must match the authenticated staff identity", async () => {
  const helper = db("helper-uid");
  await assertSucceeds(
    set(ref(helper, "chats/team/helper-message"), { by: "helper", text: "Hallo" }),
  );
  await assertFails(
    set(ref(helper, "chats/team/forged-message"), { by: "owner", text: "Gefälscht" }),
  );
  await assertFails(
    set(ref(helper, "chats/builder/helper-message"), { by: "helper", text: "Hallo" }),
  );

  const builder = db("builder-uid");
  await assertFails(get(ref(builder, "chats/team")));
  await assertFails(get(ref(builder, "staffUsers")));
  await assertFails(get(ref(builder, "staffDirectory")));
  await assertSucceeds(
    set(ref(builder, "chats/builder/builder-message"), { by: "builder", text: "Hallo" }),
  );
  await assertFails(
    set(ref(builder, "chats/team/builder-message"), { by: "builder", text: "Nicht erlaubt" }),
  );
  await assertFails(
    set(ref(builder, "chats/builder/forged-message"), { by: "owner", text: "Gefälscht" }),
  );

  const manager = db("buildmanager-uid");
  await assertSucceeds(get(ref(manager, "chats/builder")));
  await assertFails(
    set(ref(manager, "chats/team/manager-message"), { by: "buildmanager", text: "Nicht erlaubt" }),
  );
  await assertSucceeds(
    set(ref(manager, "chats/builder/manager-message"), { by: "buildmanager", text: "Hallo" }),
  );
  await assertFails(
    set(ref(db("paused-helper-uid"), "chats/team/paused-message"), {
      by: "pausedhelper",
      text: "Gesperrt",
    }),
  );
});

test("staff logs require server-consistent actor fields and cannot be overwritten", async () => {
  const owner = db("owner-uid");
  await assertSucceeds(get(ref(owner, "staffLog")));
  for (const entry of [
    {
      by: "owner",
      action: "Role changed",
      detail: "helper -> admin",
      ts: 1000,
    },
    {
      by: "helper",
      action: "Role changed",
      detail: "spoofed actor",
      ts: 1000,
    },
    {
      by: "owner",
      action: "Role changed",
      detail: "forged extra field",
      ts: 1000,
      metadata: "not allowed",
    },
  ]) {
    await assertFails(set(ref(owner, `staffLog/${Math.random().toString(36).slice(2)}`), entry));
  }
  await assertFails(set(ref(db("helper-uid"), "staffLog/log-3"), {
    by: "helper",
    action: "Role changed",
    detail: "",
    ts: 1000,
  }));
  await assertFails(set(ref(db("paused-owner-uid"), "staffLog/log-4"), {
    by: "pausedowner",
    action: "Role changed",
    detail: "",
    ts: 1000,
  }));
});

test("direct Firebase community access remains denied", async () => {
  for (const database of [environment.unauthenticatedContext().database(), db("owner-uid")]) {
    await assertFails(get(ref(database, "community_reviews")));
    await assertFails(set(ref(database, "community_reviews/review-1"), { status: "approved" }));
  }
});
