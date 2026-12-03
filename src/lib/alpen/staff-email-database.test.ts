import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { staffSetupDatabaseRequest } from "./staff-email-database.ts";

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
});
