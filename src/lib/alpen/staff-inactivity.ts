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
