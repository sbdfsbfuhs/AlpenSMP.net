export async function captureStaffLoginSideEffect(
  operation: () => Promise<unknown>,
  warning: string,
  timeoutMs = 1500,
): Promise<string | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      operation(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("side effect timeout")), timeoutMs);
      }),
    ]);
    return undefined;
  } catch (error) {
    const detail =
      error instanceof Error
        ? error.message === "side effect timeout"
          ? "Zeitüberschreitung"
          : error.message
        : "Unbekannter Fehler";
    return `${warning} (${detail})`;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
