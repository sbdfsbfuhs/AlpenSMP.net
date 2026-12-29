import { useEffect, useRef, useState } from "react";
import { SITE } from "@/lib/alpen/site";

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme: "dark";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]',
    );
    const script = existing ?? document.createElement("script");
    let timer = 0;
    const cleanup = () => {
      window.clearTimeout(timer);
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };
    const onLoad = () => {
      cleanup();
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error("Turnstile API did not initialize."));
    };
    const onError = () => {
      cleanup();
      if (!existing) script.remove();
      reject(new Error("Turnstile script could not be loaded."));
    };

    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("Turnstile script loading timed out."));
    }, 15_000);

    if (!existing) {
      script.src = SCRIPT_URL;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    scriptPromise = null;
    throw error;
  });

  return scriptPromise;
}

export function TurnstileField({
  onToken,
  resetKey,
}: {
  onToken: (token: string) => void;
  resetKey: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [status, setStatus] = useState("Bot-Schutz wird geladen …");

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;
    onTokenRef.current("");

    if (!SITE.turnstileSiteKey) {
      setStatus("Der Bot-Schutz ist nicht konfiguriert. Bitte versuche es später erneut.");
      return;
    }

    void loadTurnstile()
      .then((api) => {
        if (cancelled || !containerRef.current) return;
        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: SITE.turnstileSiteKey,
          theme: "dark",
          callback: (token) => {
            onTokenRef.current(token);
            setStatus("Bot-Schutz bestätigt.");
          },
          "expired-callback": () => {
            onTokenRef.current("");
            setStatus("Die Prüfung ist abgelaufen. Bitte bestätige sie erneut.");
          },
          "error-callback": () => {
            onTokenRef.current("");
            setStatus("Die Prüfung ist fehlgeschlagen. Bitte versuche es erneut.");
          },
        });
        setStatus("Bitte bestätige die Bot-Schutz-Prüfung.");
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("Bot-Schutz konnte nicht geladen werden. Bitte lade die Seite neu.");
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (resetKey === 0) return;
    onTokenRef.current("");
    if (widgetIdRef.current && window.turnstile) {
      setStatus("Bot-Schutz wird erneuert …");
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetKey]);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="cf-turnstile min-h-[65px]"
        data-sitekey={SITE.turnstileSiteKey}
        data-theme="dark"
      />
      <p className="text-xs text-muted" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
