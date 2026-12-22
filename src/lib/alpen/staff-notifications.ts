export const STAFF_NOTIFICATION_AREAS = [
  "moderation",
  "absence",
  "help",
  "community",
  "tasks",
] as const;

export type StaffNotificationArea = (typeof STAFF_NOTIFICATION_AREAS)[number];
export type StaffSeenState = Partial<Record<StaffNotificationArea, number>>;

type NotificationItem = {
  archived?: boolean;
  status?: string;
  ts?: number;
  updatedAt?: number;
  endsAt?: number | null;
  done?: boolean;
  assignee?: string;
  acceptedBy?: string;
  scope?: string;
};

type NotificationRows = Record<string, NotificationItem>;

export function isStaffNotificationArea(value: string): value is StaffNotificationArea {
  return STAFF_NOTIFICATION_AREAS.includes(value as StaffNotificationArea);
}

export function normalizeStaffSeen(value: unknown): StaffSeenState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const seen: StaffSeenState = {};
  for (const area of STAFF_NOTIFICATION_AREAS) {
    const timestamp = record[area];
    if (typeof timestamp === "number" && Number.isFinite(timestamp) && timestamp > 0) {
      seen[area] = timestamp;
    }
  }
  return seen;
}

export function mergeStaffSeen(...states: StaffSeenState[]): StaffSeenState {
  const merged: StaffSeenState = {};
  for (const area of STAFF_NOTIFICATION_AREAS) {
    const latest = Math.max(0, ...states.map((state) => state[area] || 0));
    if (latest > 0) merged[area] = latest;
  }
  return merged;
}

function activityTime(item: NotificationItem) {
  const updatedAt = item.updatedAt;
  return typeof updatedAt === "number" && Number.isFinite(updatedAt) && updatedAt > 0
    ? updatedAt
    : typeof item.ts === "number" && Number.isFinite(item.ts) && item.ts > 0
      ? item.ts
      : 0;
}

function countFresh(
  rows: NotificationRows,
  since: number,
  include: (item: NotificationItem) => boolean = () => true,
) {
  return Object.values(rows).filter((item) =>
    item && item.archived !== true && activityTime(item) > since && include(item),
  ).length;
}

function taskIsRelevant(item: NotificationItem, username: string, role: string) {
  if (role === "owner") return true;
  if (item.acceptedBy) return item.acceptedBy === username;
  return !item.assignee || item.assignee === username || item.scope === "all";
}

export function countStaffNotifications(input: {
  seen: StaffSeenState;
  username: string;
  role: string;
  now: number;
  bans: NotificationRows;
  warnings: NotificationRows;
  absences: NotificationRows;
  helpRequests: NotificationRows;
  communityReviews: NotificationRows;
  communityImages: NotificationRows;
  tasks: NotificationRows;
}): StaffSeenState {
  const { seen, username, role, now } = input;
  return {
    moderation:
      countFresh(input.bans, seen.moderation || 0) +
      countFresh(input.warnings, seen.moderation || 0, (item) =>
        item.endsAt == null || item.endsAt > now,
      ),
    absence: countFresh(input.absences, seen.absence || 0),
    help: countFresh(input.helpRequests, seen.help || 0),
    community:
      countFresh(input.communityReviews, seen.community || 0, (item) =>
        !item.status || item.status === "pending",
      ) +
      countFresh(input.communityImages, seen.community || 0, (item) =>
        !item.status || item.status === "pending",
      ),
    tasks: countFresh(input.tasks, seen.tasks || 0, (item) =>
      item.status !== "archived" &&
      item.done !== true &&
      taskIsRelevant(item, username, role),
    ),
  };
}

export function sumStaffNotifications(
  areas: readonly string[],
  counts: Partial<Record<string, number>>,
) {
  return areas.reduce((total, area) => total + Math.max(0, counts[area] || 0), 0);
}
