import {
  isValidMinecraftUsername,
  staffMinecraftNameFromConsent,
} from "./staff-consent.ts";

export const PUBLIC_TEAM_ROLES = [
  "owner",
  "admin",
  "helper",
  "supporter",
  "buildmanager",
  "builder",
  "streamer",
] as const;
export type PublicTeamRole = (typeof PUBLIC_TEAM_ROLES)[number];

export type PublicTeamMember = {
  minecraftName: string;
  role: PublicTeamRole;
};

type StaffAccount = {
  uid?: unknown;
  disabled?: unknown;
  activityConsent?: unknown;
  [key: string]: unknown;
};
type StaffDirectoryEntry = { role?: unknown; disabled?: unknown; [key: string]: unknown };
type StaffChatProfile = { minecraftName?: unknown; [key: string]: unknown };

const PUBLIC_TEAM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidPublicTeamId(value: unknown): value is string {
  return typeof value === "string" && PUBLIC_TEAM_ID.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isStaffKey(value: string) {
  return /^[a-z0-9._-]{2,24}$/.test(value);
}

export function isPublicTeamRole(value: unknown): value is PublicTeamRole {
  return PUBLIC_TEAM_ROLES.some((role) => role === value);
}

export function publicTeamMemberFromProfile(
  directory: StaffDirectoryEntry | null | undefined,
  profile: StaffChatProfile | null | undefined,
): PublicTeamMember | null {
  if (
    !directory ||
    directory.disabled !== false ||
    !isPublicTeamRole(directory.role) ||
    !isValidMinecraftUsername(profile?.minecraftName)
  ) {
    return null;
  }

  return { minecraftName: profile.minecraftName, role: directory.role };
}

export function publicTeamMemberFromAccount(
  directory: StaffDirectoryEntry | null | undefined,
  account: StaffAccount | null | undefined,
  profile: StaffChatProfile | null | undefined,
): PublicTeamMember | null {
  const consentMinecraftName = staffMinecraftNameFromConsent(account?.activityConsent);
  const resolvedProfile = consentMinecraftName
    ? { ...(profile ?? {}), minecraftName: consentMinecraftName }
    : profile;
  return publicTeamMemberFromProfile(directory, resolvedProfile);
}

export function buildPublicTeamRoster(
  accounts: Record<string, StaffAccount> | null | undefined,
  directory: Record<string, StaffDirectoryEntry> | null | undefined,
  profiles: Record<string, StaffChatProfile | null> | null | undefined,
): Record<string, PublicTeamMember> {
  const rows: Array<[string, PublicTeamMember]> = [];
  const seenMinecraftNames = new Set<string>();
  const seenIds = new Set<string>();
  for (const [name, account] of Object.entries(accounts ?? {})) {
    if (!isStaffKey(name) || typeof account?.uid !== "string" || account.disabled === true)
      continue;
    if (!isValidPublicTeamId(account.publicTeamId)) continue;
    const member = publicTeamMemberFromAccount(directory?.[name], account, profiles?.[name]);
    if (!member) continue;
    const normalizedMinecraftName = member.minecraftName.toLowerCase();
    if (seenMinecraftNames.has(normalizedMinecraftName)) {
      throw new Error("Mehrere Staff-Profile verwenden denselben Minecraft-Namen.");
    }
    if (seenIds.has(account.publicTeamId))
      throw new Error("Mehrere Staff-Konten verwenden dieselbe Team-ID.");
    seenMinecraftNames.add(normalizedMinecraftName);
    seenIds.add(account.publicTeamId);
    rows.push([account.publicTeamId, member]);
  }
  return Object.fromEntries(rows);
}

export function parsePublicTeamRoster(value: unknown): {
  synced: boolean;
  members: PublicTeamMember[];
} {
  if (value === null) return { synced: false, members: [] };
  if (!isRecord(value) || typeof value["~synced"] !== "boolean") {
    throw new Error("Die öffentliche Teamliste hat ein ungültiges Format.");
  }
  if (!value["~synced"]) return { synced: false, members: [] };

  const members: PublicTeamMember[] = [];
  const seenMinecraftNames = new Set<string>();
  for (const [name, valueForName] of Object.entries(value)) {
    if (name === "~synced") continue;
    if (
      !isValidPublicTeamId(name) ||
      !isRecord(valueForName) ||
      Object.keys(valueForName).length !== 2 ||
      !("minecraftName" in valueForName) ||
      !("role" in valueForName) ||
      !isValidMinecraftUsername(valueForName.minecraftName) ||
      !isPublicTeamRole(valueForName.role)
    ) {
      throw new Error("Die öffentliche Teamliste enthält ungültige Profildaten.");
    }

    const normalizedMinecraftName = valueForName.minecraftName.toLowerCase();
    if (seenMinecraftNames.has(normalizedMinecraftName)) {
      throw new Error("Die öffentliche Teamliste enthält einen doppelten Minecraft-Namen.");
    }
    seenMinecraftNames.add(normalizedMinecraftName);
    members.push({
      minecraftName: valueForName.minecraftName,
      role: valueForName.role,
    });
  }

  return {
    synced: true,
    members: members.sort((left, right) => {
      const roleOrder =
        PUBLIC_TEAM_ROLES.indexOf(left.role) - PUBLIC_TEAM_ROLES.indexOf(right.role);
      return roleOrder || left.minecraftName.localeCompare(right.minecraftName, "de");
    }),
  };
}
