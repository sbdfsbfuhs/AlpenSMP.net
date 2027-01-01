import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasCurrentStaffActivityConsent,
  hasCurrentStaffWorldTimeConsent,
  isValidMinecraftUsername,
  staffAvatarFailureFallback,
  staffMinecraftNameFromConsent,
  staffSkinAvatarUrl,
  staffSkinDetailAvatarUrl,
  STAFF_ACTIVITY_CONSENT_VERSION,
  STAFF_WORLD_TIME_CONSENT_VERSION,
} from "./staff-consent.ts";
import {
  canPublishCommunityItem,
  canShowCommunityItem,
  communitySubmissionGaps,
} from "./community-consent.ts";
import { communityShotCaption } from "./community-caption.ts";
import { formatBanDuration, shouldArchivePermanentBan, type PermanentBanState } from "./moderation.ts";
import { can } from "./roles.ts";
import { moveStaffLayoutTab, normalizeStaffLayout, reorderStaffLayoutTab } from "./staff-layout.ts";
import { captureStaffLoginSideEffect } from "./staff-login-audit.ts";
import { diffStaffTabs, staffTabsForRole } from "./staff-onboarding.ts";

describe("moderation role access", () => {
  it("lets supporters write warnings and notes without granting ban permissions", () => {
    for (const role of ["owner", "admin", "helper"]) {
      assert.equal(can(role, "moderation"), true);
      assert.equal(can(role, "moderationRead"), true);
    }
    assert.equal(can("supporter", "moderation"), false);
    assert.equal(can("supporter", "moderationRead"), true);
    assert.equal(can("supporter", "warnings"), true);
    assert.equal(can("supporter", "notes"), true);
  });

  it("allows only owners and admins to edit the shared player command catalog", () => {
    for (const role of ["owner", "admin"]) {
      assert.equal(can(role, "commandsRead"), true);
      assert.equal(can(role, "commandsEdit"), true);
    }
    for (const role of ["helper", "supporter"]) {
      assert.equal(can(role, "commandsRead"), true);
      assert.equal(can(role, "commandsEdit"), false);
    }
    assert.equal(can("builder", "commandsRead"), false);
    assert.equal(can("builder", "commandsEdit"), false);
  });
});

describe("staff onboarding area access", () => {
  const tabs = [
    { id: "moderation", area: "moderation" },
    { id: "commands", area: "commandsRead" },
    { id: "rules", area: "rulesRead" },
    { id: "roster", area: "roster" },
    { id: "users", area: "roles" },
  ] as const;

  it("uses the same role permissions as the Staff-Center navigation", () => {
    assert.deepEqual(
      staffTabsForRole("supporter", tabs).map((tab) => tab.id),
      ["moderation", "commands", "rules", "roster"],
    );
    assert.deepEqual(staffTabsForRole("builder", tabs).map((tab) => tab.id), []);
    assert.deepEqual(
      staffTabsForRole("buildmanager", tabs).map((tab) => tab.id),
      ["roster", "users"],
    );
  });

  it("shows which navigation areas were added or removed after a role change", () => {
    const builderTabs = staffTabsForRole("builder", tabs);
    const managerTabs = staffTabsForRole("buildmanager", tabs);
    const promotion = diffStaffTabs(builderTabs, managerTabs);
    const demotion = diffStaffTabs(managerTabs, builderTabs);

    assert.deepEqual(promotion.added.map((tab) => tab.id), ["roster", "users"]);
    assert.deepEqual(promotion.removed, []);
    assert.deepEqual(demotion.added, []);
    assert.deepEqual(demotion.removed.map((tab) => tab.id), ["roster", "users"]);
  });
});

describe("staff activity consent", () => {
  const consent = {
    version: STAFF_ACTIVITY_CONSENT_VERSION,
    acceptedAt: 1_800_000_000_000,
    minecraftName: "Test_Player",
  };

  it("accepts only a current consent record with a valid Minecraft name", () => {
    assert.equal(isValidMinecraftUsername("Test_Player"), true);
    assert.equal(isValidMinecraftUsername("ab"), false);
    assert.equal(isValidMinecraftUsername("name with spaces"), false);
    assert.equal(staffMinecraftNameFromConsent(consent), "Test_Player");
    assert.equal(staffMinecraftNameFromConsent({ minecraftName: "wrong name" }), undefined);
    assert.equal(staffMinecraftNameFromConsent(null), undefined);
    assert.equal(
      staffSkinAvatarUrl(staffMinecraftNameFromConsent(consent)),
      "https://mc-heads.net/avatar/Test_Player/64",
    );
    assert.equal(staffSkinAvatarUrl(undefined), "");
    assert.equal(
      staffSkinDetailAvatarUrl(staffMinecraftNameFromConsent(consent)),
      "https://mc-heads.net/head/Test_Player/512",
    );
    assert.equal(staffSkinDetailAvatarUrl(undefined), "");
    assert.equal(hasCurrentStaffActivityConsent(consent), true);
    assert.equal(hasCurrentStaffActivityConsent({ ...consent, version: "old-version" }), false);
    assert.equal(hasCurrentStaffActivityConsent({ ...consent, acceptedAt: NaN }), false);
    assert.equal(hasCurrentStaffActivityConsent({ ...consent, minecraftName: "invalid name" }), false);
    assert.equal(hasCurrentStaffActivityConsent(null), false);
  });

  it("retries a failed skin avatar with delayed cache-busted URLs before falling back", () => {
    const skinAvatar = staffSkinAvatarUrl(consent.minecraftName);
    const uploadedAvatar = "data:image/jpeg;base64,SGVsbG8=";

    assert.deepEqual(
      staffAvatarFailureFallback(uploadedAvatar, uploadedAvatar, skinAvatar, 0, 123),
      { source: skinAvatar, skinRetryCount: 0, retryAfterMs: 0 },
    );
    assert.deepEqual(
      staffAvatarFailureFallback(skinAvatar, uploadedAvatar, skinAvatar, 0, 123),
      { source: `${skinAvatar}?retry=123`, skinRetryCount: 1, retryAfterMs: 750 },
    );
    assert.deepEqual(
      staffAvatarFailureFallback(`${skinAvatar}?retry=123`, uploadedAvatar, skinAvatar, 1, 456),
      { source: `${skinAvatar}?retry=456`, skinRetryCount: 2, retryAfterMs: 2000 },
    );
    assert.deepEqual(
      staffAvatarFailureFallback(`${skinAvatar}?retry=456`, uploadedAvatar, skinAvatar, 2, 789),
      { source: `${skinAvatar}?retry=789`, skinRetryCount: 3, retryAfterMs: 5000 },
    );
    assert.deepEqual(
      staffAvatarFailureFallback(`${skinAvatar}?retry=789`, uploadedAvatar, skinAvatar, 3, 999),
      { source: "", skinRetryCount: 3, retryAfterMs: 0 },
    );
  });
});

describe("staff world-time consent", () => {
  const consent = {
    version: STAFF_WORLD_TIME_CONSENT_VERSION,
    acceptedAt: 1_800_000_000_000,
  };

  it("requires a separate current opt-in and does not change the existing activity consent", () => {
    assert.equal(hasCurrentStaffWorldTimeConsent(consent), true);
    assert.equal(hasCurrentStaffWorldTimeConsent({ ...consent, version: "old-version" }), false);
    assert.equal(hasCurrentStaffWorldTimeConsent({ ...consent, acceptedAt: 0 }), false);
    assert.equal(hasCurrentStaffWorldTimeConsent(null), false);
    assert.equal(
      hasCurrentStaffActivityConsent({
        version: STAFF_ACTIVITY_CONSENT_VERSION,
        acceptedAt: consent.acceptedAt,
        minecraftName: "Test_Player",
      }),
      true,
    );
  });
});

describe("staff login audit availability", () => {
  it("allows authentication to continue when a non-critical login side effect is unavailable", async () => {
    assert.equal(
      await captureStaffLoginSideEffect(async () => undefined, "Audit nicht erreichbar"),
      undefined,
    );
    assert.equal(
      await captureStaffLoginSideEffect(async () => {
        throw new Error("Relay offline");
      }, "Audit nicht erreichbar"),
      "Audit nicht erreichbar (Relay offline)",
    );
    assert.equal(
      await captureStaffLoginSideEffect(() => new Promise(() => {}), "Audit nicht erreichbar", 1),
      "Audit nicht erreichbar (Zeitüberschreitung)",
    );
  });
});

describe("staff center personal layout", () => {
  const tabIds = ["moderation", "roster", "absence", "help"];
  const defaults = ["moderation", "roster", "absence"];

  it("uses safe defaults and keeps every allowed area accessible", () => {
    assert.deepEqual(normalizeStaffLayout(null, tabIds, defaults), {
      quickTabs: defaults,
      moreTabs: ["help"],
    });
  });

  it("drops unknown and duplicate tabs from saved preferences", () => {
    assert.deepEqual(
      normalizeStaffLayout(
        {
          quickTabs: ["help", "help", "unknown"],
          moreTabs: ["moderation", "help"],
        },
        tabIds,
        defaults,
      ),
      {
        quickTabs: ["help"],
        moreTabs: ["moderation", "roster", "absence"],
      },
    );
  });

  it("moves and reorders tabs without losing any area", () => {
    const layout = normalizeStaffLayout(null, tabIds, defaults);
    const moved = moveStaffLayoutTab(layout, "help", "quickTabs");
    const reordered = reorderStaffLayoutTab(moved, "quickTabs", "help", -1);
    assert.deepEqual(reordered.quickTabs, ["moderation", "roster", "help", "absence"]);
    assert.deepEqual(reordered.moreTabs, []);
  });
});

describe("permanent-ban archiving", () => {
  const now = Date.parse("2026-11-10T12:00:00.000Z");
  const oldMinecraftBan: PermanentBanState & { minecraftBanKey: string } = {
    duration: "Permanent",
    ts: now - 86_400_000,
    minecraftBanKey: "uuid:player",
  };

  it("archives old permanent Minecraft bans after 24 hours", () => {
    assert.equal(shouldArchivePermanentBan(oldMinecraftBan, now), true);
  });

  it("keeps recent, pending, and already archived bans out of the archive", () => {
    assert.equal(shouldArchivePermanentBan({ duration: "Permanent", ts: now - 1 }, now), false);
    assert.equal(shouldArchivePermanentBan({ ...oldMinecraftBan, pending: true }, now), false);
    assert.equal(shouldArchivePermanentBan({ ...oldMinecraftBan, archived: true }, now), false);
  });
});

describe("ban duration history", () => {
  const startsAt = Date.parse("2026-11-25T19:15:00.000Z");

  it("shows elapsed duration from timestamps for archived bans", () => {
    assert.equal(
      formatBanDuration({
        ts: startsAt,
        endsAt: startsAt + 86_400_000,
      }),
      "1 Tag",
    );
    assert.equal(
      formatBanDuration({
        ts: startsAt,
        endsAt: startsAt + 4 * 86_400_000,
      }),
      "4 Tage",
    );
  });

  it("does not derive a duration when timestamps are unavailable or invalid", () => {
    assert.equal(formatBanDuration({}), null);
    assert.equal(formatBanDuration({ ts: startsAt, endsAt: startsAt }), null);
    assert.equal(formatBanDuration({ ts: startsAt + 1, endsAt: startsAt }), null);
  });
});

describe("community publication consent", () => {
  it("allows internal submissions without public consent", () => {
    assert.deepEqual(
      communitySubmissionGaps({
        name: "Spieler",
        text: "Guter Server",
        kind: "both",
        hasFile: true,
        submissionAcknowledged: false,
        publicationConsent: false,
        imageRightsConfirmed: false,
      }),
      ["Bestätigung zur Prüfung"],
    );
    assert.deepEqual(
      communitySubmissionGaps({
        name: "Spieler",
        text: "Guter Server",
        kind: "both",
        hasFile: true,
        submissionAcknowledged: true,
        publicationConsent: false,
        imageRightsConfirmed: false,
      }),
      [],
    );
    assert.deepEqual(
      communitySubmissionGaps({
        name: "Spieler",
        text: "Guter Server",
        kind: "review",
        hasFile: false,
        submissionAcknowledged: true,
        publicationConsent: false,
        imageRightsConfirmed: false,
      }),
      [],
    );
    assert.deepEqual(
      communitySubmissionGaps({
        name: "Spieler",
        text: "Guter Server",
        kind: "both",
        hasFile: true,
        submissionAcknowledged: true,
        publicationConsent: true,
        imageRightsConfirmed: false,
      }),
      ["Bestätigung der Bildrechte"],
    );
  });

  describe("community image captions", () => {
    it("restores only truncated legacy captions from the matching public review", () => {
      const oldCaption = "x".repeat(120);
      const completeReview = `${oldCaption} and the rest of the review`;
      const shot = { caption: oldCaption, imageUrl: "shot-url" };
      const review = { imageUrl: "shot-url", text: completeReview };

      assert.equal(communityShotCaption(shot, [review]), completeReview);
      assert.equal(communityShotCaption(shot, [{ ...review, imageUrl: "other-shot" }]), oldCaption);
      assert.equal(
        communityShotCaption({ ...shot, captionSource: "user" }, [review]),
        oldCaption,
      );
    });
  });

  it("requires separate publication consent and image-rights confirmation", () => {
    assert.equal(canPublishCommunityItem({ publicationConsent: true }, "review"), true);
    assert.equal(canPublishCommunityItem({ publicationConsent: true }, "image"), false);
    assert.equal(
      canPublishCommunityItem(
        {
          publicationConsent: true,
          imageRightsConfirmed: true,
        },
        "image",
      ),
      true,
    );
  });

  it("keeps denied and legacy submissions private until explicit consent is recorded", () => {
    assert.equal(
      canShowCommunityItem(
        {
          status: "approved",
          publicationConsent: false,
        },
        "review",
      ),
      false,
    );
    assert.equal(canShowCommunityItem({ status: "approved" }, "review"), false);
    assert.equal(
      canShowCommunityItem(
        { status: "approved", publicationConsent: true },
        "review",
      ),
      true,
    );
    assert.equal(
      canShowCommunityItem(
        { status: "approved", publicationConsent: true },
        "image",
      ),
      false,
    );
    assert.equal(
      canShowCommunityItem(
        { status: "approved", publicationConsent: true, imageRightsConfirmed: true },
        "image",
      ),
      true,
    );
    assert.equal(canPublishCommunityItem({ status: "pending" }, "review"), false);
  });
});
