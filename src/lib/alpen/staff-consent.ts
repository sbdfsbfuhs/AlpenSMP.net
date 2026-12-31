export const STAFF_ACTIVITY_CONSENT_VERSION = "staff-activity-v3";
export const STAFF_WORLD_TIME_CONSENT_VERSION = "staff-world-time-v1";

export class StaffActivityConsentRequired extends Error {
  constructor() {
    super("Bitte bestätige die notwendige Aktivitäts-Einwilligung.");
    this.name = "StaffActivityConsentRequired";
  }
}

export function isValidMinecraftUsername(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_]{3,16}$/.test(value);
}

export function staffMinecraftNameFromConsent(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  if (!("minecraftName" in value)) return undefined;
  return isValidMinecraftUsername(value.minecraftName) ? value.minecraftName : undefined;
}

export function staffSkinAvatarUrl(minecraftName: unknown): string {
  if (!isValidMinecraftUsername(minecraftName)) return "";
  return `https://mc-heads.net/avatar/${encodeURIComponent(minecraftName)}/64`;
}

export function staffSkinDetailAvatarUrl(minecraftName: unknown): string {
  if (!isValidMinecraftUsername(minecraftName)) return "";
  return `https://mc-heads.net/head/${encodeURIComponent(minecraftName)}/512`;
}

export function staffAvatarFailureFallback(
  failedSource: string,
  uploadedAvatar: string,
  skinAvatar: string,
  skinRetryCount: number,
  retryToken: number,
) {
  if (uploadedAvatar && failedSource === uploadedAvatar) {
    return { source: skinAvatar, skinRetryCount };
  }
  if (skinAvatar && failedSource === skinAvatar) {
    return skinRetryCount === 0
      ? { source: `${skinAvatar}?retry=${retryToken}`, skinRetryCount: 1 }
      : { source: skinAvatar, skinRetryCount };
  }
  if (skinAvatar && failedSource.startsWith(`${skinAvatar}?retry=`)) {
    return { source: "", skinRetryCount };
  }
  return { source: "", skinRetryCount };
}

export function hasCurrentStaffActivityConsent(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const consent = value as { version?: unknown; acceptedAt?: unknown; minecraftName?: unknown };
  return (
    consent.version === STAFF_ACTIVITY_CONSENT_VERSION &&
    typeof consent.acceptedAt === "number" &&
    Number.isFinite(consent.acceptedAt) &&
    consent.acceptedAt > 0 &&
    isValidMinecraftUsername(consent.minecraftName)
  );
}

export function hasCurrentStaffWorldTimeConsent(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const consent = value as { version?: unknown; acceptedAt?: unknown };
  return (
    consent.version === STAFF_WORLD_TIME_CONSENT_VERSION &&
    typeof consent.acceptedAt === "number" &&
    Number.isFinite(consent.acceptedAt) &&
    consent.acceptedAt > 0
  );
}
