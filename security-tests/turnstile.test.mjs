import assert from "node:assert/strict";
import test from "node:test";
import turnstile from "../security-api/turnstile.cjs";

const allowedHostnames = ["alpensmp.net", "www.alpensmp.net"];

function fetchResult(body, ok = true) {
  return async (url, options) => {
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.equal(options.method, "POST");
    assert.equal(options.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(options.body), {
      secret: "server-only-secret",
      response: "short-lived-token",
    });
    return { ok, json: async () => body };
  };
}

test("Turnstile accepts only successful challenges from an allowed hostname", async () => {
  const valid = await turnstile.verifyTurnstileToken("short-lived-token", {
    secretKey: "server-only-secret",
    allowedHostnames,
    fetchImpl: fetchResult({ success: true, hostname: "alpensmp.net" }),
  });
  assert.deepEqual(valid, { valid: true, unavailable: false });

  const wrongHostname = await turnstile.verifyTurnstileToken("short-lived-token", {
    secretKey: "server-only-secret",
    allowedHostnames,
    fetchImpl: fetchResult({ success: true, hostname: "untrusted.example" }),
  });
  assert.deepEqual(wrongHostname, { valid: false, unavailable: false });

  const rejected = await turnstile.verifyTurnstileToken("short-lived-token", {
    secretKey: "server-only-secret",
    allowedHostnames,
    fetchImpl: fetchResult({ success: false }),
  });
  assert.deepEqual(rejected, { valid: false, unavailable: false });
});

test("Turnstile fails closed for missing configuration and invalid tokens", async () => {
  const missingSecret = await turnstile.verifyTurnstileToken("short-lived-token", {
    allowedHostnames,
    fetchImpl: async () => {
      throw new Error("must not call provider");
    },
  });
  assert.deepEqual(missingSecret, { valid: false, unavailable: true });

  const emptyToken = await turnstile.verifyTurnstileToken("", {
    secretKey: "server-only-secret",
    allowedHostnames,
    fetchImpl: async () => {
      throw new Error("must not call provider");
    },
  });
  assert.deepEqual(emptyToken, { valid: false, unavailable: false });
});

test("Turnstile reports provider failures as unavailable without accepting the token", async () => {
  const httpFailure = await turnstile.verifyTurnstileToken("short-lived-token", {
    secretKey: "server-only-secret",
    allowedHostnames,
    fetchImpl: fetchResult({ success: true, hostname: "alpensmp.net" }, false),
  });
  assert.deepEqual(httpFailure, { valid: false, unavailable: true });

  const networkFailure = await turnstile.verifyTurnstileToken("short-lived-token", {
    secretKey: "server-only-secret",
    allowedHostnames,
    fetchImpl: async () => {
      throw new Error("provider unreachable");
    },
  });
  assert.deepEqual(networkFailure, { valid: false, unavailable: true });
});
