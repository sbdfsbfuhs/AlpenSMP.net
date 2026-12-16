const DAY_MS = 86_400_000;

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
