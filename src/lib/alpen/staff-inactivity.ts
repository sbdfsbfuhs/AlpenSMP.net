const DAY_MS = 86_400_000;

export type StaffAbsencePeriod = {
  from?: unknown;
  until?: unknown;
};

export function staffInactivityThreshold(value: unknown) {
  const days = Number(value);
  if (!Number.isFinite(days)) return 3;
  return Math.min(30, Math.max(1, Math.round(days)));
}

export function isStaffInactive(lastSeen: unknown, thresholdDays: number, now: number) {
  if (!Number.isFinite(thresholdDays) || thresholdDays < 1 || thresholdDays > 30) {
    throw new Error("Die Inaktivitätsschwelle muss zwischen 1 und 30 Tagen liegen.");
  }
  if (typeof lastSeen !== "number" || !Number.isFinite(lastSeen) || lastSeen <= 0) return true;
  return now - lastSeen >= thresholdDays * DAY_MS;
}

export function dateInZurich(timestamp = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Zurich",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(timestamp));
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

export function formatStaffLastSeenAge(lastSeen: unknown, now: number) {
  if (typeof lastSeen !== "number" || !Number.isFinite(lastSeen) || lastSeen <= 0) {
    return "noch nie online";
  }
  const lastSeenDate = Date.parse(`${dateInZurich(lastSeen)}T00:00:00.000Z`);
  const todayDate = Date.parse(`${dateInZurich(now)}T00:00:00.000Z`);
  const days = Math.max(0, Math.round((todayDate - lastSeenDate) / DAY_MS));
  if (days === 0) return "heute";
  return days === 1 ? "vor 1 Tag" : `vor ${days} Tagen`;
}

function calendarDateTimestamp(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
    ? timestamp
    : null;
}

function addCalendarDays(value: string, days: number) {
  const timestamp = calendarDateTimestamp(value);
  return timestamp === null
    ? null
    : new Date(timestamp + days * DAY_MS).toISOString().slice(0, 10);
}

function zurichMidnight(value: string) {
  const utcMidnight = calendarDateTimestamp(value);
  if (utcMidnight === null) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Zurich",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMidnight));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);
  const localAsUtc = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return utcMidnight - (localAsUtc - utcMidnight);
}

export function staffActivityBaselineAfterAbsences(
  lastSeen: unknown,
  absences: readonly StaffAbsencePeriod[],
  now: number,
) {
  let timestamp =
    typeof lastSeen === "number" && Number.isFinite(lastSeen) && lastSeen > 0
      ? lastSeen
      : null;
  let resumedAt: number | null = null;
  const today = dateInZurich(now);

  for (const absence of absences) {
    const from = calendarDateTimestamp(absence.from);
    const until = calendarDateTimestamp(absence.until);
    if (from === null || until === null || until < from) continue;
    const returnDate = addCalendarDays(String(absence.until), 1);
    if (!returnDate || returnDate > today) continue;
    const returnAt = zurichMidnight(returnDate);
    if (returnAt !== null && (timestamp === null || returnAt > timestamp)) {
      timestamp = returnAt;
      resumedAt = returnAt;
    }
  }

  return { timestamp, resumedAt };
}

export function staffAbsenceDaysRemaining(until: unknown, today: string) {
  const untilDate = calendarDateTimestamp(until);
  const todayDate = calendarDateTimestamp(today);
  if (untilDate === null || todayDate === null || untilDate < todayDate) return null;
  return Math.round((untilDate - todayDate) / DAY_MS);
}
