import type { ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";

const FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return FALLBACK_MESSAGE;
}

function isChunkError(message: string) {
  return (
    message.includes("dynamically imported module") ||
    message.includes("importing a module script failed") ||
    (
      message.includes("Cannot read properties of undefined") &&
      (message.includes("default") || message.includes("component"))
    )
  );
}

export function AppErrorComponent({ error }: ErrorComponentProps) {
  const message = errorMessage(error);

  useEffect(() => {
    if (!isChunkError(message)) return;
    const key = "alpen-chunk-reload-at";
    const last = Number(window.sessionStorage.getItem(key) || 0);
    if (Date.now() - last < 20_000) return;
    window.sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
  }, [message]);

  return (
    <main
      className={
        "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center " +
        "bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
      }
    >
      <span className="text-red-500" aria-hidden="true">
        <TriangleAlert className="size-10" strokeWidth={2} />
      </span>
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400">
        {message}
      </p>
      <button className="btn-brand mt-2" type="button" onClick={() => window.location.reload()}>
        Seite neu laden
      </button>
    </main>
  );
}
