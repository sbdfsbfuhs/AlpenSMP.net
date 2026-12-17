import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const passwordResetInput = z.object({
  email: z.string().email().max(254),
});

const emailVerificationInput = z.object({
  idToken: z.string().min(20).max(8192),
  expectedUid: z.string().min(1).max(128),
  newEmail: z.string().email().max(254),
});

const staffSetupInput = z.object({
  idToken: z.string().min(20).max(8192),
  username: z.string().regex(/^[a-z0-9._-]{2,24}$/i),
  email: z.string().email().max(254),
  rollbackOnSendFailure: z.boolean().optional(),
});

const inactivityReminderInput = z.object({
  idToken: z.string().min(20).max(8192),
  username: z.string().regex(/^[a-z0-9._-]{2,24}$/i),
});

const emailTemplateTestInput = z.object({
  idToken: z.string().min(20).max(8192),
  kind: z.enum(["password-reset", "email-verification", "staff-invitation", "staff-inactivity"]),
});

const requestPasswordResetServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => passwordResetInput.parse(input))
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const { sendStaffPasswordReset } = await import("./staff-email.server");
    await sendStaffPasswordReset(data.email);
    return { ok: true };
  });

const requestEmailVerificationServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => emailVerificationInput.parse(input))
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const { sendStaffEmailVerification } = await import("./staff-email.server");
    return sendStaffEmailVerification(data);
  });

const setupStaffEmailServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => staffSetupInput.parse(input))
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const { setStaffEmailAndSendSetupLink } = await import("./staff-email.server");
    await setStaffEmailAndSendSetupLink(data);
    return { ok: true };
  });

const sendStaffInactivityReminderServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => inactivityReminderInput.parse(input))
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const { sendStaffInactivityReminder } = await import("./staff-email.server");
    await sendStaffInactivityReminder(data);
    return { ok: true };
  });

const sendStaffEmailTemplateTestServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => emailTemplateTestInput.parse(input))
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const { sendStaffEmailTemplateTest } = await import("./staff-email.server");
    return sendStaffEmailTemplateTest(data);
  });

export function requestStaffPasswordReset(email: string) {
  return requestPasswordResetServer({ data: { email } });
}

export function setupStaffEmail(input: {
  idToken: string;
  username: string;
  email: string;
  rollbackOnSendFailure?: boolean;
}) {
  return setupStaffEmailServer({ data: input });
}

export function requestStaffEmailVerification(input: {
  idToken: string;
  expectedUid: string;
  newEmail: string;
}) {
  return requestEmailVerificationServer({ data: input });
}

export function requestStaffInactivityReminder(input: {
  idToken: string;
  username: string;
}) {
  return sendStaffInactivityReminderServer({ data: input });
}

export type StaffEmailTestKind = z.infer<typeof emailTemplateTestInput>["kind"];

export function requestStaffEmailTemplateTest(input: {
  idToken: string;
  kind: StaffEmailTestKind;
}) {
  return sendStaffEmailTemplateTestServer({ data: input });
}
