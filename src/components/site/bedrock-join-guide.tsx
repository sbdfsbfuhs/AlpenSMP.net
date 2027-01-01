import { ArrowLeft, ArrowRight, Check, Plus } from "lucide-react";
import { useState } from "react";
import { CopyIp } from "@/components/site/live";
import { SITE } from "@/lib/alpen/site";

const STEPS = [
  {
    title: "Minecraft öffnen und Spielen wählen",
    description:
      "Starte Minecraft Bedrock auf Handy, Tablet oder Windows-PC. Tippe im Startmenü auf „Spielen“.",
  },
  {
    title: "Den Server-Tab öffnen",
    description: "Wechsle oben in der Spielen-Ansicht zum Tab „Server“.",
  },
  {
    title: "Einen Server hinzufügen",
    description: "Tippe in der Serverliste auf „Server hinzufügen“.",
  },
  {
    title: "AlpenSMP eintragen",
    description: "Name, Adresse und Port eintragen. Danach speichern und dem Server beitreten.",
  },
] as const;

function BedrockScreen({ step }: { step: number }) {
  return (
    <div className="bedrock-guide-screen" aria-hidden="true">
      <div className="bedrock-guide-screen-top">
        <span className="bedrock-guide-mark" aria-hidden="true">
          A
        </span>
        <span>
          ALPENSMP <small>BEDROCK-ANLEITUNG</small>
        </span>
        <span className="bedrock-guide-step-count">{String(step + 1).padStart(2, "0")} / 04</span>
      </div>
      {step === 0 ? (
        <div className="bedrock-guide-start">
          <p>WILLKOMMEN ZURÜCK</p>
          <div className="bedrock-guide-main-action">
            Spielen <ArrowRight aria-hidden="true" />
          </div>
          <div className="bedrock-guide-muted-action">Einstellungen</div>
          <div className="bedrock-guide-muted-action">Marketplace</div>
        </div>
      ) : null}
      {step === 1 ? (
        <div className="bedrock-guide-server-view">
          <h3>Spielen</h3>
          <div className="bedrock-guide-tabs">
            <span>Welten</span>
            <span>Realms</span>
            <span className="is-current">Server</span>
          </div>
          <div className="bedrock-guide-server-rows" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      ) : null}
      {step === 2 ? (
        <div className="bedrock-guide-add-server">
          <div className="bedrock-guide-plus">
            <Plus aria-hidden="true" />
          </div>
          <strong>Server hinzufügen</strong>
          <span>Neuen Server zur Liste hinzufügen</span>
        </div>
      ) : null}
      {step === 3 ? (
        <div className="bedrock-guide-fields">
          <div>
            <span>Servername</span>
            <strong>AlpenSMP</strong>
          </div>
          <div>
            <span>Serveradresse</span>
            <strong>{SITE.play}</strong>
          </div>
          <div>
            <span>Port</span>
            <strong>{SITE.bedrockPort}</strong>
          </div>
          <div className="bedrock-guide-save">
            <Check aria-hidden="true" /> Speichern und spielen
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function BedrockJoinGuide() {
  const [step, setStep] = useState(0);

  return (
    <article
      id="bedrock-guide"
      className="card bedrock-join-guide p-5 sm:p-6"
      aria-labelledby="bedrock-guide-title"
    >
      <div className="mb-5">
        <p className="kicker">Bedrock · Handy, Tablet, Windows</p>
        <h2 id="bedrock-guide-title" className="mt-2 text-xl font-semibold">
          AlpenSMP auf Bedrock hinzufügen
        </h2>
      </div>
      <BedrockScreen step={step} />
      <nav className="bedrock-guide-progress" aria-label="Anleitungsschritte">
        {STEPS.map((item, index) => (
          <button
            key={item.title}
            type="button"
            className={`bedrock-guide-progress-step${index === step ? " is-current" : ""}${index < step ? " is-done" : ""}`}
            aria-label={`Schritt ${index + 1}: ${item.title}`}
            aria-current={index === step ? "step" : undefined}
            onClick={() => setStep(index)}
          >
            {index < step ? <Check aria-hidden="true" /> : index + 1}
          </button>
        ))}
      </nav>
      <div className="bedrock-guide-instructions" aria-live="polite" aria-atomic="true">
        <span className="bedrock-guide-step-label">
          SCHRITT {step + 1} / {STEPS.length}
        </span>
        <h3>{STEPS[step].title}</h3>
        <p>{STEPS[step].description}</p>
      </div>
      <div className="bedrock-guide-navigation">
        <button
          type="button"
          className="btn-ghost"
          disabled={step === 0}
          onClick={() => setStep((current) => Math.max(0, current - 1))}
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Zurück
        </button>
        <button
          type="button"
          className="btn-brand"
          onClick={() => setStep((current) => (current + 1) % STEPS.length)}
        >
          {step === STEPS.length - 1 ? "Von vorn" : "Weiter"}
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="bedrock-guide-copy">
        <p>Für das Adressfeld bitte diese Werte verwenden:</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <CopyIp value={SITE.play} label="Bedrock-Adresse" compact />
          <CopyIp value={SITE.bedrockPort} label="Bedrock-Port" compact />
        </div>
        <p className="bedrock-guide-footnote">
          Bedrock nutzt die play-Adresse direkt und ignoriert den Java-SRV-Eintrag.
        </p>
      </div>
    </article>
  );
}
