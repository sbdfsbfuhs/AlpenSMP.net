export type StaffSetupDatabaseCredential =
  | { kind: "firebase-id-token"; token: string }
  | { kind: "oauth-access-token"; token: string };

export type StaffSetupDatabaseQuery = {
  orderByChild: string;
  equalTo: string;
};

export async function readStaffSetupRecordWithCredentialFallback<T>(
  readRecord: (credential: StaffSetupDatabaseCredential) => Promise<T>,
  primaryCredential: StaffSetupDatabaseCredential,
  getFallbackCredential: () => Promise<StaffSetupDatabaseCredential>,
): Promise<{ record: T; credential: StaffSetupDatabaseCredential }> {
  try {
    return {
      record: await readRecord(primaryCredential),
      credential: primaryCredential,
    };
  } catch (error) {
    const status =
      typeof error === "object" && error !== null && "status" in error
        ? error.status
        : undefined;
    if (status !== 401 && status !== 403) throw error;

    const credential = await getFallbackCredential();
    return { record: await readRecord(credential), credential };
  }
}

export function staffSetupDatabaseRequest(
  databaseUrl: string,
  path: string,
  credential: StaffSetupDatabaseCredential,
  query?: StaffSetupDatabaseQuery,
) {
  const url = new URL(`${path}.json`, `${databaseUrl}/`);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (query) {
    url.searchParams.set("orderBy", JSON.stringify(query.orderByChild));
    url.searchParams.set("equalTo", JSON.stringify(query.equalTo));
  }
  if (credential.kind === "firebase-id-token") {
    url.searchParams.set("auth", credential.token);
  } else {
    headers.Authorization = `Bearer ${credential.token}`;
  }
  return { url, headers };
}
