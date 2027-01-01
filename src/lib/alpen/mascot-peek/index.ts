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
  /** Zeiten in Millisekunden. */
  firstDelay?: number;
  stay?: number;
  pause?: number;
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

const LEAN = 0.38;

export function createMascotPeek(options: MascotPeekOptions): MascotPeek {
  const { parent, onOpen, onHide, firstDelay = 2500, stay = 7500, pause = 25000 } = options;
  const lines = options.lines?.length ? options.lines : MASCOT_LINES;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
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
    mascot = createMascot({ host: figure, waveEvery: 0, base: false });
  } catch (error) {
    root.remove();
    throw error;
  }

  let next = 0;
  let away = false;
  let chatOpen = false;
  let held = false;
  let timers: number[] = [];
  const clear = () => {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  };
  const later = (run: () => void, ms: number) => timers.push(window.setTimeout(run, ms));

  const rest = () => {
    clear();
    root.classList.remove("is-out");
    mascot.setLean(0.12);
    // Bei reduzierter Bewegung bleibt es bei einem einzigen Auftritt
    if (!away && !reduced.matches) later(() => show(), pause);
  };
  const leave = () => {
    if (chatOpen) return;
    // Solange die Maus oder der Fokus darauf liegt, bleibt die Figur da
    if (held || root.querySelector(":focus-visible")) {
      clear();
      later(leave, 1500);
    } else rest();
  };
  const show = (line?: string) => {
    if (away) return;
    clear();
    if (document.hidden) {
      later(() => show(line), 3000);
      return;
    }
    bubble.textContent = line ?? lines[next++ % lines.length] ?? "";
    root.classList.add("is-out");
    mascot.setLean(LEAN);
    later(() => mascot.play("wave"), reduced.matches ? 0 : 450);
    if (!reduced.matches && stay > 6500) later(() => mascot.play("wave"), 4100);
    later(leave, stay);
  };

  root.addEventListener("pointerenter", (event) => {
    held = event.pointerType === "mouse";
  });
  root.addEventListener("pointerleave", () => {
    held = false;
  });
  figure.addEventListener("click", onOpen);
  bubble.addEventListener("click", onOpen);
  figure.addEventListener("focus", () => {
    if (figure.matches(":focus-visible") && !root.classList.contains("is-out")) show();
  });
  mascot.setLean(0.12);
  later(() => show(), firstDelay);

  return {
    show,
    setAway(value) {
      if (value === away) return;
      away = value;
      root.classList.toggle("is-away", away);
      root.inert = away;
      if (away) rest();
      else if (chatOpen) show();
      else rest();
    },
    setChatOpen(value) {
      if (value === chatOpen) return;
      chatOpen = value;
      if (chatOpen) {
        if (!away && !root.classList.contains("is-out")) show();
      } else {
        rest();
      }
    },
    play: (name) => mascot.play(name),
    dispose() {
      clear();
      mascot.dispose();
      root.remove();
    },
  };
}
