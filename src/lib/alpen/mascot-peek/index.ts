import { createMascot, type Mascot, type MascotAction } from "./mascot.js";

export type { MascotAction } from "./mascot.js";

/** Sätze der Sprechblase. Der erste kommt immer zuerst, danach geht es der Reihe nach weiter. */
export const MASCOT_LINES = [
  "Servus! Schön, dass du da bist.",
  "Hast du eine Frage zu AlpenSMP? Frag mich einfach.",
  "Ich bin die AlpenKI. Klopf ruhig mal an!",
  "Java oder Bedrock? Bei uns geht beides.",
  "Grüezi! Brauchst du Hilfe?",
];

export interface MascotPeekOptions {
  /** Element, in das die Figur eingesetzt wird, z. B. ein leeres div. */
  parent: HTMLElement;
  /** Klick auf Figur oder Sprechblase, hier den KI-Chat öffnen. */
  onOpen: () => void;
  /** Klick auf "Ausblenden". Ohne Angabe gibt es den Knopf nicht. */
  onHide?: () => void;
  lines?: string[];
}

export interface MascotPeek {
  /** Sofort auftreten, wahlweise mit eigenem Satz. */
  show(line?: string): void;
  /** true: ganz aus dem Bild, wenn eine Bildschirmtastatur Platz braucht. */
  setAway(away: boolean): void;
  /** Hält die Figur sichtbar, solange der Chat geöffnet ist. */
  setChatOpen(open: boolean): void;
  play(name: MascotAction): void;
  dispose(): void;
}

const LEAN = 0.55;

export function createMascotPeek(options: MascotPeekOptions): MascotPeek {
  const { parent, onOpen, onHide } = options;
  const lines = options.lines?.length ? options.lines : MASCOT_LINES;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };

  const root = make("div", "mascot-peek");
  const figure = make("button", "mascot-peek-figure");
  figure.type = "button";
  figure.setAttribute("aria-label", "AlpenKI öffnen");
  const bubble = make("button", "mascot-peek-bubble");
  bubble.type = "button";
  bubble.setAttribute("aria-label", "AlpenKI öffnen");
  root.append(figure, bubble);
  if (onHide) {
    const hide = make("button", "mascot-peek-hide");
    hide.type = "button";
    hide.textContent = "Ausblenden";
    hide.addEventListener("click", onHide);
    root.append(hide);
  }
  parent.append(root);

  let mascot: Mascot;
  try {
    mascot = createMascot({ host: figure, waveEvery: 8, base: false });
  } catch (error) {
    root.remove();
    throw error;
  }

  let next = 0;
  let away = false;
  let chatOpen = false;
  let held = false;
  let timers: number[] = [];
  let thoughtTimer = 0;
  let thoughtEndTimer = 0;
  const clear = () => {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  };
  const later = (run: () => void, ms: number) => timers.push(window.setTimeout(run, ms));
  const clearThought = () => {
    window.clearTimeout(thoughtTimer);
    window.clearTimeout(thoughtEndTimer);
    thoughtTimer = 0;
    thoughtEndTimer = 0;
    root.classList.remove("is-thinking");
  };
  const scheduleThought = () => {
    window.clearTimeout(thoughtTimer);
    if (away || chatOpen || held || document.hidden) return;
    thoughtTimer = window.setTimeout(() => {
      thoughtTimer = 0;
      if (away || chatOpen || held || document.hidden || root.querySelector(":focus-visible")) {
        scheduleThought();
        return;
      }

      const dots = document.createElement("span");
      dots.className = "mascot-thinking-dots";
      dots.setAttribute("aria-hidden", "true");
      for (let index = 0; index < 3; index += 1) {
        dots.append(document.createElement("i"));
      }
      bubble.replaceChildren(dots);
      bubble.setAttribute("aria-label", "AlpenKI denkt nach");
      root.classList.add("is-thinking");
      thoughtEndTimer = window.setTimeout(() => {
        root.classList.remove("is-thinking");
        thoughtEndTimer = 0;
        scheduleThought();
      }, 1800);
    }, 14000 + Math.random() * 16000);
  };

  const rest = () => {
    clear();
    root.classList.remove("is-out");
    clearThought();
    mascot.setLean(0.45);
  };
  const revealFigure = () => {
    if (away) return;
    root.classList.add("is-out");
    mascot.setLean(LEAN);
  };
  const leave = () => {
    if (chatOpen) return;
    // Solange die Maus oder der Fokus darauf liegt, bleibt die Figur da
    if (held || root.querySelector(":focus-visible")) {
      clear();
      later(leave, 1500);
      return;
    }
    rest();
    scheduleThought();
  };
  const show = (line?: string) => {
    if (away || chatOpen || document.hidden) return;
    clear();
    clearThought();
    bubble.textContent = line ?? lines[next++ % lines.length] ?? "";
    bubble.removeAttribute("aria-label");
    revealFigure();
  };

  root.addEventListener("pointerenter", (event) => {
    held = event.pointerType === "mouse";
    if (held) show();
  });
  root.addEventListener("pointerleave", () => {
    held = false;
    leave();
  });
  figure.addEventListener("click", onOpen);
  bubble.addEventListener("click", onOpen);
  figure.addEventListener("focus", () => {
    if (figure.matches(":focus-visible") && !root.classList.contains("is-out")) show();
  });
  root.addEventListener("focusout", (event) => {
    if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
    leave();
  });
  const onVisibilityChange = () => {
    if (document.hidden) clearThought();
    else scheduleThought();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);
  mascot.setLean(0.45);
  scheduleThought();

  return {
    show,
    setAway(value) {
      if (value === away) return;
      away = value;
      root.classList.toggle("is-away", away);
      root.inert = away;
      mascot.setAway(away);
      if (away) rest();
      else if (chatOpen) revealFigure();
      else {
        rest();
        scheduleThought();
      }
    },
    setChatOpen(value) {
      if (value === chatOpen) return;
      chatOpen = value;
      root.classList.toggle("is-chat-open", chatOpen);
      if (chatOpen) {
        clear();
        clearThought();
        revealFigure();
      } else if (!away && (held || root.querySelector(":focus-visible"))) {
        show();
      } else {
        rest();
        scheduleThought();
      }
    },
    play: (name) => mascot.play(name),
    dispose() {
      clear();
      clearThought();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      mascot.dispose();
      root.remove();
    },
  };
}
