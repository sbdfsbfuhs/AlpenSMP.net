export type PermanentBanState = {
  archived?: boolean;
  pending?: boolean;
  duration?: string;
  endsAt?: number | null;
  confirmedAt?: number;
  ts?: number;
};

export function isPermanentBan(item: { duration?: string; endsAt?: number | null }) {
  if (item.endsAt) return false;
  const duration = (item.duration || "").toLowerCase();
  return duration.includes("perm") || duration.includes("∞");
}

export function shouldArchivePermanentBan(item: PermanentBanState, now = Date.now()) {
  if (item.archived || item.pending || !isPermanentBan(item)) return false;
  const start = item.confirmedAt || item.ts || 0;
  return start > 0 && now - start >= 86_400_000;
}

export function formatBanDuration(item: { ts?: number; endsAt?: number | null }) {
  const startedAt = item.ts;
  const endsAt = item.endsAt;
  if (
    typeof startedAt !== "number" ||
    !Number.isFinite(startedAt) ||
    typeof endsAt !== "number" ||
    !Number.isFinite(endsAt)
  ) {
    return null;
  }

  let seconds = Math.round((endsAt - startedAt) / 1000);
  if (seconds <= 0) return null;

  const units: [number, (value: number) => string][] = [
    [86_400, (value) => `${value} ${value === 1 ? "Tag" : "Tage"}`],
    [3_600, (value) => `${value} Std.`],
    [60, (value) => `${value} Min.`],
    [1, (value) => `${value} Sek.`],
  ];
  const parts: string[] = [];
  for (const [unitSeconds, label] of units) {
    const value = Math.floor(seconds / unitSeconds);
    if (value > 0) {
      parts.push(label(value));
      seconds %= unitSeconds;
    }
  }
  return parts.join(" ");
}
