import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  acceptStaffDeviceRequest,
  loadStaffDeviceApprovalRequests,
  type StaffDeviceApprovalRequest,
} from "@/lib/alpen/staff-device-auth";
import { ensureIdToken } from "@/lib/alpen/fb-auth";

export function StaffDeviceApprovalPrompt({ uid }: { uid: string }) {
  const [requests, setRequests] = useState<StaffDeviceApprovalRequest[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [actionError, setActionError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const laterButtonRef = useRef<HTMLButtonElement>(null);
  const activeRequest = requests.find((request) => !dismissedIds.has(request.challengeId));
  const activeChallengeId = activeRequest?.challengeId;

  useEffect(() => {
    let active = true;
    let loading = false;

    const refresh = async () => {
      if (loading) return;
      loading = true;
      try {
        const idToken = await ensureIdToken();
        if (!idToken) throw new Error("Bitte melde dich erneut an.");
        const nextRequests = await loadStaffDeviceApprovalRequests(idToken);
        if (!active) return;
        const requestIds = new Set(nextRequests.map((request) => request.challengeId));
        setRequests(nextRequests);
        setDismissedIds((current) => new Set([...current].filter((id) => requestIds.has(id))));
        setLoadError("");
      } catch (error) {
        if (!active) return;
        console.error("[Staff Center] DEVICE-APPROVAL-001: Geräteanfragen konnten nicht geladen werden.", error);
        setLoadError(
          error instanceof Error
            ? error.message
            : "Geräteanfragen konnten nicht geladen werden. Bitte versuche es erneut.",
        );
      } finally {
        loading = false;
      }
    };

    void refresh();
    const timer = window.setInterval(() => void refresh(), 20_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [uid]);

  useEffect(() => {
    if (!activeChallengeId) return;
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    laterButtonRef.current?.focus();
    return () => {
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [activeChallengeId]);

  function dismissRequest(challengeId: string) {
    setDismissedIds((current) => new Set(current).add(challengeId));
    setActionError("");
  }

  async function approveRequest(request: StaffDeviceApprovalRequest) {
    setBusy(true);
    setActionError("");
    try {
      const idToken = await ensureIdToken();
      if (!idToken) throw new Error("Bitte melde dich erneut an.");
      await acceptStaffDeviceRequest(idToken, request.challengeId);
      setRequests((current) =>
        current.filter((item) => item.challengeId !== request.challengeId),
      );
      setDismissedIds((current) => new Set(current).add(request.challengeId));
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Geräteanfrage konnte nicht bestätigt werden. Bitte versuche es erneut.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !busy) {
      event.preventDefault();
      if (activeRequest) dismissRequest(activeRequest.challengeId);
      return;
    }
    if (event.key !== "Tab") return;

    const focusable = dialogRef.current?.querySelectorAll<HTMLButtonElement>(
      "button:not(:disabled)",
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (typeof document === "undefined" || (!activeRequest && !loadError)) return null;

  return createPortal(
    <>
      {activeRequest ? (
        <div className="fixed inset-0 z-[160] grid place-items-center overflow-y-auto bg-black/75 p-4">
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-device-approval-title"
            aria-describedby="staff-device-approval-description"
            tabIndex={-1}
            onKeyDown={handleDialogKeyDown}
            className="card card-still panel-in motion-reduce:animate-none max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto p-5 shadow-2xl"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">
              Sicherheitsanfrage
            </p>
            <h2 id="staff-device-approval-title" className="mt-2 text-xl font-semibold">
              Neues Gerät möchte sich anmelden
            </h2>
            <p id="staff-device-approval-description" className="mt-3 text-sm text-muted">
              Ein anderes Gerät wartet auf deine Freigabe. Bestätige nur, wenn du diese Anmeldung
              selbst gestartet hast.
            </p>
            <div className="mt-4 rounded-lg border border-line bg-surface/60 p-3">
              <p className="font-medium">{activeRequest.deviceLabel}</p>
              <p className="mt-1 text-xs text-muted">
                Angefragt: {new Date(activeRequest.createdAt).toLocaleString("de-DE")}
                {" · "}läuft ab {new Date(activeRequest.expiresAt).toLocaleTimeString("de-DE")}
              </p>
            </div>
            {actionError ? (
              <p className="mt-3 text-sm text-red-300" role="alert">{actionError}</p>
            ) : null}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                ref={laterButtonRef}
                type="button"
                className="btn-ghost"
                disabled={busy}
                onClick={() => dismissRequest(activeRequest.challengeId)}
              >
                Später
              </button>
              <button
                type="button"
                className="btn-brand"
                disabled={busy}
                onClick={() => void approveRequest(activeRequest)}
              >
                {busy ? "Wird bestätigt…" : "Gerät freigeben"}
              </button>
            </div>
            <p className="mt-3 text-xs text-muted">
              Mit „Später“ bleibt die Anfrage in „Mein Konto“ sichtbar. Du kannst sie dort prüfen.
            </p>
          </section>
        </div>
      ) : loadError ? (
        <div
          className="fixed bottom-4 right-4 z-[160] max-w-md rounded-xl border border-red-500/60 bg-red-950/95 p-4 text-sm text-red-100 shadow-2xl"
          role="alert"
        >
          <p>Geräteanfragen konnten nicht geladen werden: {loadError}</p>
        </div>
      ) : null}
    </>,
    document.body,
  );
}
