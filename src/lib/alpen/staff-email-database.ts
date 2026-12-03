export type StaffSetupDatabaseCredential =
  | { kind: "firebase-id-token"; token: string }
  | { kind: "oauth-access-token"; token: string };

export function staffSetupDatabaseRequest(
  databaseUrl: string,
  path: string,
  credential: StaffSetupDatabaseCredential,
) {
  const url = new URL(`${path}.json`, `${databaseUrl}/`);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (credential.kind === "firebase-id-token") {
    url.searchParams.set("auth", credential.token);
  } else {
    headers.Authorization = `Bearer ${credential.token}`;
  }
  return { url, headers };
}
