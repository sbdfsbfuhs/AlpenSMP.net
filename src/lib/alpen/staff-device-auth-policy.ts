export function staffDeviceExpiryIsActive(
  expiresAt: number | null | undefined,
  now: number,
) {
  return expiresAt === null || expiresAt === undefined || expiresAt > now;
}
