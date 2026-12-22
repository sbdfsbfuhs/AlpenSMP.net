import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readStaffSetupRecordWithCredentialFallback,
  staffSetupDatabaseRequest,
} from "./staff-email-database.ts";

describe("staff setup Firebase database authentication", () => {
  it("sends a Firebase ID token through the RTDB auth parameter", () => {
    const request = staffSetupDatabaseRequest(
      "https://alpensmp-ad844-default-rtdb.firebaseio.com",
      "staffUsers/alex",
      { kind: "firebase-id-token", token: "firebase-id-token" },
    );

    assert.equal(request.url.pathname, "/staffUsers/alex.json");
    assert.equal(request.url.searchParams.get("auth"), "firebase-id-token");
    assert.equal(request.headers.Authorization, undefined);
  });

  it("keeps Google OAuth access tokens in the bearer header", () => {
    const request = staffSetupDatabaseRequest(
      "https://alpensmp-ad844-default-rtdb.firebaseio.com",
      "staffUsers/alex",
      { kind: "oauth-access-token", token: "google-access-token" },
    );

    assert.equal(request.url.search, "");
    assert.equal(request.headers.Authorization, "Bearer google-access-token");
  });

  it("encodes a buildmanager absence query and keeps its Firebase ID token", () => {
    const request = staffSetupDatabaseRequest(
      "https://alpensmp-ad844-default-rtdb.firebaseio.com",
      "absences",
      { kind: "firebase-id-token", token: "firebase-id-token" },
      { orderByChild: "by", equalTo: "builder" },
    );

    assert.equal(request.url.searchParams.get("orderBy"), '"by"');
    assert.equal(request.url.searchParams.get("equalTo"), '"builder"');
    assert.equal(request.url.searchParams.get("auth"), "firebase-id-token");
  });

  it("falls back to the alternate credential only for Firebase authorization failures", async () => {
    const attempts: string[] = [];
    const result = await readStaffSetupRecordWithCredentialFallback(
      async (credential) => {
        attempts.push(credential.kind);
        if (credential.kind === "oauth-access-token") {
          throw Object.assign(new Error("Unauthorized"), { status: 401 });
        }
        return "setup-record";
      },
      { kind: "oauth-access-token", token: "google-access-token" },
      async () => ({ kind: "firebase-id-token", token: "firebase-id-token" }),
    );

    assert.deepEqual(attempts, ["oauth-access-token", "firebase-id-token"]);
    assert.equal(result.record, "setup-record");
    assert.deepEqual(result.credential, {
      kind: "firebase-id-token",
      token: "firebase-id-token",
    });
  });

  it("falls back from a Firebase ID token to OAuth for restricted setup records", async () => {
    const attempts: string[] = [];
    const result = await readStaffSetupRecordWithCredentialFallback(
      async (credential) => {
        attempts.push(credential.kind);
        if (credential.kind === "firebase-id-token") {
          throw Object.assign(new Error("Permission denied"), { status: 403 });
        }
        return "setup-record";
      },
      { kind: "firebase-id-token", token: "firebase-id-token" },
      async () => ({ kind: "oauth-access-token", token: "google-access-token" }),
    );

    assert.deepEqual(attempts, ["firebase-id-token", "oauth-access-token"]);
    assert.equal(result.record, "setup-record");
    assert.deepEqual(result.credential, {
      kind: "oauth-access-token",
      token: "google-access-token",
    });
  });

  it("does not retry database reads for non-authorization errors", async () => {
    const fallback = () => {
      throw new Error("Fallback must not be used");
    };
    const failure = Object.assign(new Error("Unavailable"), { status: 500 });

    await assert.rejects(
      readStaffSetupRecordWithCredentialFallback(
        async () => {
          throw failure;
        },
        { kind: "oauth-access-token", token: "google-access-token" },
        fallback,
      ),
      failure,
    );
  });
});
