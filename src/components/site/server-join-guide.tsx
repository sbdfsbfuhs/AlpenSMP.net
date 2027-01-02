import { ArrowLeft, ArrowRight, Check, Monitor, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { CopyIp, useServerStatus } from "@/components/site/live";
import { SITE } from "@/lib/alpen/site";

type Edition = "java" | "bedrock";
type FieldValue = { label: string; value: string; typing: boolean };

const SERVER_NAME = "AlpenSMP";

const JAVA_STEPS = [
  {
    title: "Mehrspieler öffnen",
    description: `Starte Minecraft Java ${SITE.version}. Im Startmenü klickst du auf „Mehrspieler“.`,
  },
  {
    title: "Server hinzufügen",
    description: "Klicke in der Serverliste unten auf „Server hinzufügen“.",
  },
  {
    title: "AlpenSMP eintragen",
    description: `Der Servername ist frei wählbar. Als Adresse verwendest du ${SITE.ip}; das Portfeld bleibt leer.`,
  },
  {
    title: "AlpenSMP auswählen",
    description: "Wähle AlpenSMP in deiner Serverliste aus und klicke auf „Server beitreten“.",
  },
] as const;

const BEDROCK_STEPS = [
  {
    title: "Spielen öffnen",
    description:
      "Starte Minecraft Bedrock auf Handy, Tablet oder Windows-PC und tippe auf „Spielen“.",
  },
  {
    title: "Server-Tab öffnen",
    description: "Wechsle oben in der Spielen-Ansicht zum Tab „Server“.",
  },
  {
    title: "Server hinzufügen",
    description: "Tippe links unter der Serverliste auf „Server hinzufügen“.",
  },
  {
    title: "AlpenSMP eintragen",
    description: `Trage ${SITE.play} und den Port ${SITE.bedrockPort} ein. Der Servername kann frei gewählt werden.`,
  },
] as const;

function getFieldValues(parts: string[], typedCharacters: number): FieldValue[] {
  let offset = 0;
  return parts.map((part, index) => {
    const start = offset;
    offset += part.length;
    const visibleCharacters = Math.max(0, Math.min(part.length, typedCharacters - start));
    return {
      label: index === 0 ? "Servername" : index === 1 ? "Serveradresse" : "Port",
      value: part.slice(0, visibleCharacters),
      typing: typedCharacters >= start && typedCharacters < offset,
    };
  });
}

function GameField({ label, value, typing }: FieldValue) {
  return (
    <div className="join-game-field">
      <span>{label}</span>
      <div>
        {value}
        {typing ? <i className="join-game-caret" aria-hidden="true" /> : null}
      </div>
    </div>
  );
}

function JavaScreen({
  step,
  fields,
  complete,
  serverIcon,
  onAdvance,
  onComplete,
}: {
  step: number;
  fields: FieldValue[];
  complete: boolean;
  serverIcon?: string;
  onAdvance: () => void;
  onComplete: () => void;
}) {
  return (
    <div
      role="group"
      className="join-game-window"
      aria-label={`Minecraft Java: Schritt ${step + 1}`}
    >
      {step === 0 ? (
        <div className="join-game-main-menu">
          <h3>Java Edition</h3>
          <div className="join-game-menu-options">
            <div className="join-game-menu-option">Einzelspieler</div>
            <button type="button" className="join-game-menu-option is-selected" onClick={onAdvance}>
              Mehrspieler
            </button>
            <div className="join-game-menu-option">Minecraft Realms</div>
          </div>
          <div className="join-game-menu-footer">
            <span>Optionen ...</span>
            <span>Spiel beenden</span>
          </div>
        </div>
      ) : null}
      {step === 1 ? (
        <div className="join-game-java-list">
          <div className="join-game-titlebar">Mehrspielermodus spielen</div>
          <div className="join-game-local-list">Suche nach Spielen im lokalen Netzwerk</div>
          <div className="join-game-action-row">
            <span>Server beitreten</span>
            <span>Direktverbindung</span>
            <button type="button" className="is-selected" onClick={onAdvance}>
              Server hinzufügen
            </button>
          </div>
          <div className="join-game-toolbar">
            <span>Bearbeiten</span>
            <span>Löschen</span>
            <span>Aktualisieren</span>
            <span>Zurück</span>
          </div>
        </div>
      ) : null}
      {step === 2 ? (
        <div className="join-game-form">
          <div className="join-game-titlebar">Server hinzufügen</div>
          <GameField {...fields[0]} />
          <GameField {...fields[1]} />
          <div className="join-game-resource-packs">Server-Ressourcenpakete: Abfrage</div>
          <div className="join-game-form-actions">
            <button type="button" className="is-selected" onClick={onAdvance}>
              Fertig
            </button>
            <span>Abbrechen</span>
          </div>
        </div>
      ) : null}
      {step === 3 ? (
        <div className="join-game-java-list join-game-java-list-filled">
          <div className="join-game-titlebar">Mehrspielermodus spielen</div>
          <div className="join-game-saved-server">
            <img
              className="join-game-server-icon"
              src={serverIcon ?? "/logo.png"}
              alt="Live-Server-Icon von AlpenSMP"
              width={40}
              height={40}
            />
            <span>
              <strong>AlpenSMP</strong>
              <small>
                {SITE.ip} · Minecraft {SITE.version}
              </small>
            </span>
            <Check aria-hidden="true" />
          </div>
          <div className="join-game-action-row">
            <button type="button" className="is-selected" onClick={onComplete}>
              {complete ? "Beitritt bereit" : "Server beitreten"}
            </button>
            <span>Direktverbindung</span>
            <span>Server hinzufügen</span>
          </div>
          <div className="join-game-toolbar">
            <span>Bearbeiten</span>
            <span>Löschen</span>
            <span>Aktualisieren</span>
            <span>Zurück</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function BedrockScreen({
  step,
  fields,
  saved,
  complete,
  onAdvance,
  onSave,
  onComplete,
}: {
  step: number;
  fields: FieldValue[];
  saved: boolean;
  complete: boolean;
  onAdvance: () => void;
  onSave: () => void;
  onComplete: () => void;
}) {
  return (
    <div
      role="group"
      className="join-game-window"
      aria-label={`Minecraft Bedrock: Schritt ${step + 1}`}
    >
      {step === 0 ? (
        <div className="join-game-main-menu join-game-bedrock-menu">
          <h3>Bedrock Edition</h3>
          <div className="join-game-menu-options">
            <button type="button" className="join-game-menu-option is-selected" onClick={onAdvance}>
              Spielen <ArrowRight aria-hidden="true" />
            </button>
            <div className="join-game-menu-option">Einstellungen</div>
            <div className="join-game-menu-option">Marketplace</div>
          </div>
        </div>
      ) : null}
      {step === 1 || step === 2 ? (
        <div className="join-game-bedrock-list">
          <div className="join-game-titlebar">
            <span aria-hidden="true">‹</span>
            <strong>Spielen</strong>
          </div>
          <div className="join-game-bedrock-tabs">
            <span>Welten</span>
            <span>Realms</span>
            {step === 1 ? (
              <button type="button" className="is-selected" onClick={onAdvance}>
                Server
              </button>
            ) : (
              <span className="is-selected">Server</span>
            )}
          </div>
          <div className="join-game-bedrock-columns">
            <div className="join-game-bedrock-server-list">
              <div className="join-game-bedrock-row">
                <span />
                <i />
              </div>
              <div className="join-game-bedrock-row">
                <span />
                <i />
              </div>
              <div className="join-game-bedrock-row">
                <span />
                <i />
              </div>
              {step === 2 ? (
                <button
                  type="button"
                  className="join-game-add-server is-selected"
                  onClick={onAdvance}
                >
                  Server hinzufügen
                </button>
              ) : null}
            </div>
            <div className="join-game-bedrock-detail" />
          </div>
        </div>
      ) : null}
      {step === 3 ? (
        <div className="join-game-form join-game-bedrock-form">
          <div className="join-game-titlebar">Externen Server hinzufügen</div>
          <GameField {...fields[0]} />
          <GameField {...fields[1]} />
          <GameField {...fields[2]} />
          {saved ? <p className="join-game-saved-note">AlpenSMP wurde gespeichert.</p> : null}
          <div className="join-game-form-actions join-game-bedrock-actions">
            <button
              type="button"
              onClick={onComplete}
              disabled={!fields.every((field) => field.value.length > 0)}
            >
              {complete ? "Beitritt bereit" : "Spielen"}
            </button>
            <button
              type="button"
              className="is-selected"
              onClick={onSave}
              disabled={saved || !fields.every((field) => field.value.length > 0)}
            >
              {saved ? "Gespeichert" : "Speichern"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ServerJoinGuide() {
  const { status } = useServerStatus();
  const [edition, setEdition] = useState<Edition>("java");
  const [step, setStep] = useState(0);
  const [typedCharacters, setTypedCharacters] = useState(0);
  const [saved, setSaved] = useState(false);
  const [complete, setComplete] = useState(false);
  const steps = edition === "java" ? JAVA_STEPS : BEDROCK_STEPS;
  const formStep = edition === "java" ? 2 : 3;
  const formParts =
    edition === "java" ? [SERVER_NAME, SITE.ip] : [SERVER_NAME, SITE.play, SITE.bedrockPort];
  const formLength = formParts.reduce((total, part) => total + part.length, 0);
  const fields = getFieldValues(formParts, typedCharacters);

  useEffect(() => {
    if (step !== formStep) {
      setTypedCharacters(0);
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTypedCharacters(formLength);
      return;
    }

    setTypedCharacters(0);
    let characters = 0;
    const timer = window.setInterval(() => {
      characters += 1;
      setTypedCharacters(characters);
      if (characters >= formLength) window.clearInterval(timer);
    }, 50);

    return () => window.clearInterval(timer);
  }, [edition, formLength, formStep, step]);

  function chooseEdition(nextEdition: Edition) {
    setEdition(nextEdition);
    setStep(0);
    setSaved(false);
    setComplete(false);
  }

  function goToStep(nextStep: number) {
    setStep(Math.max(0, Math.min(steps.length - 1, nextStep)));
    setSaved(false);
    setComplete(false);
  }

  function advance() {
    if (step === steps.length - 1) {
      setComplete(true);
      return;
    }
    goToStep(step + 1);
  }

  const currentStep = steps[step];
  const instructionTitle = complete
    ? "Beitrittsschritt abgeschlossen"
    : saved
      ? "AlpenSMP gespeichert"
      : currentStep.title;
  const instructionDescription = complete
    ? "Die Vorschau hat den letzten Menüschritt ausgeführt. Im echten Minecraft-Client startet hier der Beitritt."
    : saved
      ? "AlpenSMP steht jetzt in deiner Serverliste. Im Spielmenü kannst du auf „Spielen“ tippen."
      : currentStep.description;

  return (
    <article
      id="bedrock-guide"
      className="card server-join-guide p-5 sm:p-6"
      aria-labelledby="server-join-guide-title"
    >
      <div className="mb-5">
        <p className="kicker">Minecraft · Schritt für Schritt</p>
        <h2 id="server-join-guide-title" className="mt-2 text-xl font-semibold">
          AlpenSMP in Minecraft hinzufügen
        </h2>
      </div>
      <div className="join-guide-editions" role="group" aria-label="Minecraft-Edition">
        <button
          id="join-guide-java-tab"
          type="button"
          aria-pressed={edition === "java"}
          className={edition === "java" ? "is-current" : ""}
          onClick={() => chooseEdition("java")}
        >
          <Monitor aria-hidden="true" />
          <span>
            Java <small>PC und Mac</small>
          </span>
        </button>
        <button
          id="join-guide-bedrock-tab"
          type="button"
          aria-pressed={edition === "bedrock"}
          className={edition === "bedrock" ? "is-current" : ""}
          onClick={() => chooseEdition("bedrock")}
        >
          <Smartphone aria-hidden="true" />
          <span>
            Bedrock <small>Handy, Tablet</small>
          </span>
        </button>
      </div>
      <div className={`join-guide-addresses${edition === "java" ? " is-java" : ""}`}>
        <CopyIp value={edition === "java" ? SITE.ip : SITE.play} label="Adresse" compact />
        {edition === "bedrock" ? <CopyIp value={SITE.bedrockPort} label="Port" compact /> : null}
      </div>
      <div id="join-guide-game-screen">
        {edition === "java" ? (
          <JavaScreen
            step={step}
            fields={fields}
            complete={complete}
            serverIcon={status?.icon}
            onAdvance={advance}
            onComplete={() => setComplete(true)}
          />
        ) : (
          <BedrockScreen
            step={step}
            fields={fields}
            saved={saved}
            complete={complete}
            onAdvance={advance}
            onSave={() => setSaved(true)}
            onComplete={() => setComplete(true)}
          />
        )}
      </div>
      <nav
        className="join-guide-progress"
        aria-label={`${edition === "java" ? "Java" : "Bedrock"}-Anleitungsschritte`}
      >
        {steps.map((item, index) => (
          <button
            key={item.title}
            type="button"
            className={`join-guide-progress-step${index === step ? " is-current" : ""}${index < step ? " is-done" : ""}`}
            aria-label={`Schritt ${index + 1}: ${item.title}`}
            aria-current={index === step ? "step" : undefined}
            onClick={() => goToStep(index)}
          >
            {index < step ? <Check aria-hidden="true" /> : index + 1}
          </button>
        ))}
      </nav>
      <div className="join-guide-instructions" aria-live="polite" aria-atomic="true">
        <span className="join-guide-step-label">
          SCHRITT {step + 1} / {steps.length}
        </span>
        <h3>{instructionTitle}</h3>
        <p>{instructionDescription}</p>
      </div>
      <div className="join-guide-navigation">
        <button
          type="button"
          className="btn-ghost"
          disabled={step === 0}
          onClick={() => goToStep(step - 1)}
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Zurück
        </button>
        <button
          type="button"
          className="btn-brand"
          onClick={complete ? () => chooseEdition(edition) : advance}
        >
          {complete ? "Von vorn" : step === steps.length - 1 ? "Fertig" : "Weiter"}
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="join-guide-copy">
        <p>Serverdaten für {edition === "java" ? "Java" : "Bedrock"}:</p>
        <p className="join-guide-footnote">
          {edition === "java"
            ? "Das Java-Portfeld lässt du leer."
            : "Bedrock braucht die play-Adresse und den Port 19132."}
        </p>
      </div>
    </article>
  );
}
