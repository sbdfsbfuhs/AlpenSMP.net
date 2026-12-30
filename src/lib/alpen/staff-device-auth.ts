import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const idToken = z.string().min(20).max(8192);
const deviceId = z.string().regex(/^[A-Za-z0-9_-]{20,80}$/);
const challengeId = z.string().regex(/^[A-Za-z0-9_-]{24,64}$/);
const trustMode = z.enum(["30d", "manual"]);

const beginInput = z.object({
  idToken,
  deviceId,
  deviceLabel: z.string().max(120),
});

const verifyInput = z.object({
  idToken,
  challengeId,
  code: z.string().regex(/^\d{6}$/),
  trustMode,
});

const tokenOnlyInput = z.object({ idToken });
const revokeInput = z.object({ idToken, deviceId });
const approveInput = z.object({ idToken, challengeId });
const pollInput = z.object({ idToken, challengeId, deviceId, trustMode });

async function assertSameSite() {
  const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
  assertSameSiteRequest();
}

const beginStaffDeviceLoginServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => beginInput.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    const { beginStaffDeviceLogin } = await import("./staff-device-auth.server");
    return beginStaffDeviceLogin(data);
  });

const verifyStaffDeviceCodeServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => verifyInput.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    const { verifyStaffDeviceCode } = await import("./staff-device-auth.server");
    return verifyStaffDeviceCode(data);
  });

const listStaffDevicesServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => tokenOnlyInput.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    const { listStaffDevices } = await import("./staff-device-auth.server");
    return listStaffDevices(data.idToken);
  });

const revokeStaffDeviceServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => revokeInput.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    const { revokeStaffDevice } = await import("./staff-device-auth.server");
    return revokeStaffDevice(data.idToken, data.deviceId);
  });

const listStaffDeviceApprovalRequestsServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => tokenOnlyInput.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    const { listStaffDeviceApprovalRequests } = await import("./staff-device-auth.server");
    return listStaffDeviceApprovalRequests(data.idToken);
  });

const approveStaffDeviceRequestServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => approveInput.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    const { approveStaffDeviceRequest } = await import("./staff-device-auth.server");
    return approveStaffDeviceRequest(data.idToken, data.challengeId);
  });

const pollStaffDeviceApprovalServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => pollInput.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    const { pollStaffDeviceApproval } = await import("./staff-device-auth.server");
    return pollStaffDeviceApproval(data);
  });

export function requestStaffDeviceLogin(input: z.infer<typeof beginInput>) {
  return beginStaffDeviceLoginServer({ data: input });
}

export function verifyStaffDeviceLogin(input: z.infer<typeof verifyInput>) {
  return verifyStaffDeviceCodeServer({ data: input });
}

export function loadStaffDevices(idTokenValue: string) {
  return listStaffDevicesServer({ data: { idToken: idTokenValue } });
}

export function removeStaffDevice(idTokenValue: string, deviceIdValue: string) {
  return revokeStaffDeviceServer({ data: { idToken: idTokenValue, deviceId: deviceIdValue } });
}

export function loadStaffDeviceApprovalRequests(idTokenValue: string) {
  return listStaffDeviceApprovalRequestsServer({ data: { idToken: idTokenValue } });
}

export function acceptStaffDeviceRequest(idTokenValue: string, challengeIdValue: string) {
  return approveStaffDeviceRequestServer({ data: { idToken: idTokenValue, challengeId: challengeIdValue } });
}

export function checkStaffDeviceApproval(input: z.infer<typeof pollInput>) {
  return pollStaffDeviceApprovalServer({ data: input });
}

export type StaffTrustedDevice = Awaited<ReturnType<typeof loadStaffDevices>>[number];
export type StaffDeviceApprovalRequest = Awaited<
  ReturnType<typeof loadStaffDeviceApprovalRequests>
>[number];
