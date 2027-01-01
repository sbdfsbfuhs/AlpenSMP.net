import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { CopyIp } from "@/components/site/live";
import { SITE } from "@/lib/alpen/site";

const SERVER_NAME = "AlpenSMP";
const SERVER_ADDRESS = SITE.ip;
const TYPED_FORM = `${SERVER_NAME}${SERVER_ADDRESS}`;

const STEPS = [
  {
    title: "Mehrspieler öffnen",
    description: `Starte Minecraft Java ${SITE.version}. Im Startmenü wählst du „Mehrspieler“.`,
  },
  {
    title: "Server hinzufügen",
    description: "Klicke in der Serverliste unten rechts auf „Server hinzufügen“.",
  },
  {
    title: "AlpenSMP eintragen",
    description: `Als Serveradresse trägst du ${SERVER_ADDRESS} ein. Den Servernamen kannst du frei wählen; AlpenSMP ist bereits eingetippt.`,
  },
  {
    title: "Server auswählen und beitreten",
    description: "Markiere AlpenSMP in der Liste und klicke auf „Server beitreten“.",
  },
] as const;

function JavaScreen({ step, typedCharacters }: { step: number; typedCharacters: number }) {
  const nameCharacters = Math.min(typedCharacters, SERVER_NAME.length);
  const addressCharacters = Math.max(0, typedCharacters - SERVER_NAME.length);
  const typingName = step === 2 && nameCharacters < SERVER_NAME.length;
  const typingAddress =
    step === 2 &&
    nameCharacters === SERVER_NAME.length &&
    addressCharacters < SERVER_ADDRESS.length;

  return (
    <div className="java-guide-screen" aria-hidden="true">
      <div className="java-guide-screen-top">
        <span className="java-guide-mark">A</span>
        <span>
          ALPENSMP <small>JAVA EDITION · {SITE.version}</small>
        </span>
        <span className="java-guide-screen-count">{String(step + 1).padStart(2, "0")} / 04</span>
      </div>
      {step === 0 ? (
        <div className="java-guide-main-menu">
          <h3>Java Edition</h3>
          <div className="java-guide-menu-options">
            <div className="java-guide-menu-option">Einzelspieler</div>
            <div className="java-guide-menu-option is-selected">Mehrspieler</div>
            <div className="java-guide-menu-option">Minecraft Realms</div>
          </div>
          <div className="java-guide-menu-footer">
            <span>Optionen ...</span>
            <span>Spiel beenden</span>
          </div>
        </div>
      ) : null}
      {step === 1 ? (
        <div className="java-guide-server-list">
          <h3>Mehrspielermodus spielen</h3>
          <div className="java-guide-empty-list">Suche nach Spielen im lokalen Netzwerk</div>
          <div className="java-guide-server-actions">
            <span>Server beitreten</span>
            <span>Direktverbindung</span>
            <strong>Server hinzufügen</strong>
          </div>
          <div className="java-guide-server-toolbar">
            <span>Bearbeiten</span>
            <span>Löschen</span>
            <span>Aktualisieren</span>
            <span>Zurück</span>
          </div>
        </div>
      ) : null}
      {step === 2 ? (
        <div className="java-guide-add-server">
          <h3>Server hinzufügen</h3>
          <div className="java-guide-field">
            <span>Servername</span>
            <div>
              {SERVER_NAME.slice(0, nameCharacters)}
              {typingName ? <i className="java-guide-caret" /> : null}
            </div>
          </div>
          <div className="java-guide-field java-guide-field-address">
            <span>Serveradresse</span>
            <div>
              {SERVER_ADDRESS.slice(0, addressCharacters)}
              {typingAddress ? <i className="java-guide-caret" /> : null}
            </div>
          </div>
          <div className="java-guide-resource-packs">Server-Ressourcenpakete: Abfrage</div>
          <div className="java-guide-form-actions">
            <strong>Fertig</strong>
            <span>Abbrechen</span>
          </div>
        </div>
      ) : null}
      {step === 3 ? (
        <div className="java-guide-server-list java-guide-server-list-filled">
          <h3>Mehrspielermodus spielen</h3>
          <div className="java-guide-saved-server">
            <span className="java-guide-server-mark">A</span>
            <span>
              <strong>AlpenSMP</strong>
              <small>
                {SERVER_ADDRESS} · Minecraft {SITE.version}
              </small>
            </span>
            <Check aria-hidden="true" />
          </div>
          <div className="java-guide-server-actions">
            <strong>Server beitreten</strong>
            <span>Direktverbindung</span>
            <span>Server hinzufügen</span>
          </div>
          <div className="java-guide-server-toolbar">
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

export function JavaJoinGuide() {
  const [step, setStep] = useState(0);
  const [typedCharacters, setTypedCharacters] = useState(0);

  useEffect(() => {
    if (step !== 2) {
      setTypedCharacters(0);
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTypedCharacters(TYPED_FORM.length);
      return;
    }

    setTypedCharacters(0);
    let characters = 0;
    const timer = window.setInterval(() => {
      characters += 1;
      setTypedCharacters(characters);
      if (characters >= TYPED_FORM.length) window.clearInterval(timer);
    }, 50);

    return () => window.clearInterval(timer);
  }, [step]);

  return (
    <article
      id="java-guide"
      className="card java-join-guide p-5 sm:p-6"
      aria-labelledby="java-guide-title"
    >
      <div className="mb-5">
        <p className="kicker">Java · PC und Mac</p>
        <h2 id="java-guide-title" className="mt-2 text-xl font-semibold">
          AlpenSMP in Java hinzufügen
        </h2>
      </div>
      <JavaScreen step={step} typedCharacters={typedCharacters} />
      <nav className="join-guide-progress" aria-label="Java-Anleitungsschritte">
        {STEPS.map((item, index) => (
          <button
            key={item.title}
            type="button"
            className={`join-guide-progress-step${index === step ? " is-current" : ""}${index < step ? " is-done" : ""}`}
            aria-label={`Schritt ${index + 1}: ${item.title}`}
            aria-current={index === step ? "step" : undefined}
            onClick={() => setStep(index)}
          >
            {index < step ? <Check aria-hidden="true" /> : index + 1}
          </button>
        ))}
      </nav>
      <div className="join-guide-instructions" aria-live="polite" aria-atomic="true">
        <span className="join-guide-step-label">
          SCHRITT {step + 1} / {STEPS.length}
        </span>
        <h3>{STEPS[step].title}</h3>
        <p>{STEPS[step].description}</p>
      </div>
      <div className="join-guide-navigation">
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
      <div className="join-guide-copy">
        <p>Für den Java-Servereintrag:</p>
        <CopyIp value={SERVER_ADDRESS} label="Java-Adresse" compact />
        <p className="join-guide-footnote">
          Das Portfeld lässt du leer. Minecraft findet den Java-Port über die Serveradresse.
        </p>
      </div>
    </article>
  );
}
