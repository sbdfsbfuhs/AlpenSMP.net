const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DEFAULT_INACTIVITY_HOURS = 48;
const MAX_INACTIVITY_HOURS = 720;
const CURRENT_INACTIVITY_THRESHOLD_VERSION = 2;

export type StaffAbsencePeriod = {
  from?: unknown;
  until?: unknown;
};

export function staffInactivityThreshold(value: unknown, version?: unknown) {
  const days = Number(value);
  if (!Number.isFinite(days)) return 2;
  if (version !== CURRENT_INACTIVITY_THRESHOLD_VERSION && days === 3) return 2;
  return Math.min(30, Math.max(1, Math.round(days)));
}

export function staffInactivityHours(value: unknown, version?: unknown) {
  const hours = Number(value);
  if (!Number.isFinite(hours)) return DEFAULT_INACTIVITY_HOURS;
  if (version !== CURRENT_INACTIVITY_THRESHOLD_VERSION && hours === 72) return DEFAULT_INACTIVITY_HOURS;
  return Math.min(MAX_INACTIVITY_HOURS, Math.max(1, Math.round(hours)));
}

export function isStaffInactive(lastSeen: unknown, thresholdDays: number, now: number) {
  if (!Number.isFinite(thresholdDays) || thresholdDays < 1 || thresholdDays > 30) {
    throw new Error("Die Inaktivitätsschwelle muss zwischen 1 und 30 Tagen liegen.");
  }
  if (typeof lastSeen !== "number" || !Number.isFinite(lastSeen) || lastSeen <= 0) return true;
  return now - lastSeen >= thresholdDays * DAY_MS;
}

export function isStaffInactiveForHours(lastSeen: unknown, thresholdHours: number, now: number) {
  if (!Number.isFinite(thresholdHours) || thresholdHours < 1 || thresholdHours > MAX_INACTIVITY_HOURS) {
    throw new Error("Die Inaktivitätsschwelle muss zwischen 1 und 720 Stunden liegen.");
  }
  if (typeof lastSeen !== "number" || !Number.isFinite(lastSeen) || lastSeen <= 0) return true;
  return now - lastSeen >= thresholdHours * HOUR_MS;
}

export function isStaffInactiveOnWebsiteAndMinecraft(
  websiteLastSeen: unknown,
  websiteThresholdDays: number,
  minecraftLastSeen: unknown,
  minecraftThresholdHours: number,
  now: number,
) {
  return isStaffInactive(websiteLastSeen, websiteThresholdDays, now)
    && isStaffInactiveForHours(minecraftLastSeen, minecraftThresholdHours, now);
}

export function latestMinecraftActivityAt(value: unknown, now: number) {
  if (!isRecord(value)) return null;
  const hourly = isRecord(value.hourly) ? value.hourly : value;
  let latest: number | null = null;
  for (const [date, hours] of Object.entries(hourly)) {
    if (calendarDateTimestamp(date) === null || !isRecord(hours)) continue;
    for (const [hour, bucket] of Object.entries(hours)) {
      if (!/^(?:0|[1-9]|1\d|2[0-3])$/.test(hour) || !isRecord(bucket)) continue;
      if (typeof bucket.active !== "number" || !Number.isFinite(bucket.active) || bucket.active <= 0) continue;
      const start = Date.parse(`${date}T${hour.padStart(2, "0")}:00:00.000Z`);
      if (!Number.isFinite(start) || start > now) continue;
      const bucketEnd = Math.min(now, start + HOUR_MS);
      latest = latest === null ? bucketEnd : Math.max(latest, bucketEnd);
    }
  }
  const active = isRecord(value.active) ? value.active : null;
  const daily = active && isRecord(active.daily) ? active.daily : null;
  if (daily) {
    for (const [date, seconds] of Object.entries(daily)) {
      const start = calendarDateTimestamp(date);
      if (start === null || typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0 || start > now) continue;
      const dayEnd = start + DAY_MS;
      latest = latest === null ? dayEnd : Math.max(latest, dayEnd);
    }
  }
  return latest;
}

export type MinecraftActivitySlot = {
  date: string;
  hour: number | null;
  kind: "active" | "afk" | "mixed" | "legacy";
  precision?: "week";
};

export function latestMinecraftActivitySlot(value: unknown, now: number): MinecraftActivitySlot | null {
  if (!isRecord(value)) return null;
  const hourly = isRecord(value.hourly) ? value.hourly : {};
  const today = dateInZurich(now);
  const currentHour = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Zurich",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(new Date(now)));
  const candidates: MinecraftActivitySlot[] = [];

  for (const [date, hours] of Object.entries(hourly)) {
    if (calendarDateTimestamp(date) === null || date > today || !isRecord(hours)) continue;
    for (const [hour, bucket] of Object.entries(hours)) {
      if (!/^(?:0|[1-9]|1\d|2[0-3])$/.test(hour) || !isRecord(bucket)) continue;
      const hourNumber = Number(hour);
      if (date === today && hourNumber > currentHour) continue;
      const active = typeof bucket.active === "number" && Number.isFinite(bucket.active) && bucket.active > 0;
      const afk = typeof bucket.afk === "number" && Number.isFinite(bucket.afk) && bucket.afk > 0;
      if (!active && !afk) continue;
      candidates.push({
        date,
        hour: hourNumber,
        kind: active && afk ? "mixed" : active ? "active" : "afk",
      });
    }
  }

  for (const kind of ["active", "afk", "legacy"] as const) {
    const metric = isRecord(value[kind]) ? value[kind] : null;
    const daily = metric && isRecord(metric.daily) ? metric.daily : null;
    if (!daily) continue;
    for (const [date, seconds] of Object.entries(daily)) {
      if (
        calendarDateTimestamp(date) === null
        || date > today
        || typeof seconds !== "number"
        || !Number.isFinite(seconds)
        || seconds <= 0
      ) continue;
      candidates.push({ date, hour: null, kind });
    }
  }

  const latest = candidates.reduce<MinecraftActivitySlot | null>((current, candidate) => {
    if (
      !current
      || candidate.date > current.date
      || (candidate.date === current.date && (candidate.hour ?? -1) > (current.hour ?? -1))
    ) return candidate;
    if (
      candidate.date === current.date
      && candidate.hour === current.hour
      && ((candidate.kind === "active" && current.kind === "afk")
        || (candidate.kind === "afk" && current.kind === "active"))
    ) {
      return { ...current, kind: "mixed" };
    }
    return current;
  }, null);
  if (latest) return latest;

  const legacy = isRecord(value.legacy) ? value.legacy : null;
  const weekly = legacy && isRecord(legacy.weekly) ? legacy.weekly : null;
  if (!weekly) return null;
  const latestWeek = Object.entries(weekly)
    .filter(([week, seconds]) =>
      calendarDateTimestamp(week) !== null &&
      week <= today &&
      typeof seconds === "number" &&
      Number.isFinite(seconds) &&
      seconds > 0)
    .map(([week]) => week)
    .sort()
    .at(-1);
  return latestWeek
    ? { date: latestWeek, hour: null, kind: "legacy", precision: "week" }
    : null;
}

export function formatMinecraftActivitySlot(slot: MinecraftActivitySlot, now: number) {
  const dateLabel = slot.date === dateInZurich(now)
    ? "Heute"
    : new Intl.DateTimeFormat("de-CH", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${slot.date}T12:00:00.000Z`));
  if (slot.precision === "week") {
    return `Historische Verbindungszeit · Woche ab ${dateLabel}`;
  }
  const kindLabel = {
    active: "Aktiv",
    afk: "AFK",
    mixed: "Aktiv-/AFK-Zeit",
    legacy: "Historische Verbindungszeit",
  }[slot.kind];
  if (slot.hour === null) return `${kindLabel} · ${dateLabel} · nur Tageswert`;
  const start = String(slot.hour).padStart(2, "0");
  const end = String((slot.hour + 1) % 24).padStart(2, "0");
  return `${kindLabel} · ${dateLabel} · ca. ${start}:00–${end}:00 Uhr`;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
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
