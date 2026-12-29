import { useEffect, useState, type ReactNode } from "react";
import {
  hasCurrentStaffWorldTimeConsent,
  STAFF_WORLD_TIME_CONSENT_VERSION,
} from "@/lib/alpen/staff-consent";
import { fbGet, fbSet } from "@/lib/alpen/staff";

type ConsentState = "checking" | "required" | "accepted" | "error";

export function StaffWorldTimeConsentGate({
  username,
  onDecline,
  children,
}: {
  username: string;
  onDecline: () => void;
  children: ReactNode;
}) {
  const [state, setState] = useState<ConsentState>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fbGet<{ worldActivityConsent?: unknown }>(`staffUsers/${username}`)
      .then((profile) => {
        if (active) {
          setState(
            hasCurrentStaffWorldTimeConsent(profile?.worldActivityConsent) ? "accepted" : "required",
          );
        }
      })
      .catch((cause: unknown) => {
        console.error("[Staff Center] WORLD-TIME-CONSENT-001: Weltzeit-Freigabe konnte nicht geprüft werden.", cause);
        if (active) {
          setError("Die Weltzeit-Freigabe konnte nicht geprüft werden. Bitte Verbindung und Berechtigung prüfen.");
          setState("error");
        }
      });
    return () => {
      active = false;
    };
  }, [username]);

  async function accept() {
    setBusy(true);
    setError("");
    try {
      await fbSet(`staffUsers/${username}/worldActivityConsent`, {
        version: STAFF_WORLD_TIME_CONSENT_VERSION,
        acceptedAt: Date.now(),
      });
      setState("accepted");
    } catch (cause) {
      console.error("[Staff Center] WORLD-TIME-CONSENT-002: Weltzeit-Freigabe konnte nicht gespeichert werden.", cause);
      setError(cause instanceof Error ? cause.message : "Die Freigabe konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "checking") {
    return <p className="text-muted" role="status">Prüfe die erforderliche Weltzeit-Freigabe…</p>;
  }

  if (state === "accepted") return children;

  if (state === "error") {
    return <section className="rounded-xl border border-red-500/60 bg-red-950/50 p-4 text-sm" role="alert">
      <p>{error}</p>
      <button type="button" className="btn-ghost mt-3" onClick={() => window.location.reload()}>
        Erneut prüfen
      </button>
    </section>;
  }

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/80 p-4">
      <section
        aria-labelledby="staff-world-time-consent-title"
        aria-modal="true"
        className="card card-still panel-in max-h-[90vh] w-full max-w-xl overflow-y-auto p-5 shadow-2xl"
        role="dialog"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-brand">Erforderlich für den Staff-Center-Zugang</p>
        <h2 id="staff-world-time-consent-title" className="mt-2 text-xl font-semibold">
          Weltzeiten freigeben
        </h2>
        <p className="mt-3 text-sm text-muted">
          Dein Minecraft-Name wird etwa alle 10 Sekunden mit deiner aktuellen Welt abgeglichen.
          Gespeichert werden wöchentliche Spielzeiten je Welt, einschliesslich AFK-Zeit, höchstens
          365 Tage und nicht rückwirkend.
        </p>
        <p className="mt-2 text-xs text-muted">
          Owner sehen Teamwerte; Buildmanager ihre eigenen Werte und die ihrer Builder. Die
          Freigabe bleibt von Aktivitätsdaten getrennt.
        </p>
        <details className="mt-3 rounded-lg border border-line bg-surface/40">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-sky-300 underline underline-offset-4">
            Alle Details anzeigen
          </summary>
          <p className="px-3 pb-3 text-xs leading-relaxed text-muted">
            Der Abgleich erfasst deinen Minecraft-Namen und die aktuelle Welt. Daraus werden
            Wochenwerte je Welt gebildet; die Zeit umfasst auch AFK-Zeit. Die Erfassung ist nicht
            rückwirkend. Owner sehen Teamwerte, Buildmanager nur ihre eigenen Werte und die ihrer
            Builder. Du kannst diese Freigabe in „Mein Konto“ widerrufen. Gespeicherte Weltzeiten
            werden dann gelöscht und du wirst abgemeldet. Für einen erneuten Staff-Center-Zugang
            musst du die Freigabe wieder erteilen.
          </p>
        </details>
        <p className="mt-2 text-xs">
          <a className="text-brand underline" href="/datenschutz" target="_blank" rel="noopener noreferrer">
            Datenschutzerklärung öffnen
          </a>
        </p>
        {error ? <p className="mt-3 text-sm text-red-300" role="alert">{error}</p> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="btn-brand" onClick={() => void accept()} disabled={busy}>
            {busy ? "Freigabe wird gespeichert…" : "Ja, Weltzeiten freigeben"}
          </button>
          <button type="button" className="btn-ghost" onClick={onDecline} disabled={busy}>
            Ablehnen und abmelden
          </button>
        </div>
      </section>
    </div>
  );
}
