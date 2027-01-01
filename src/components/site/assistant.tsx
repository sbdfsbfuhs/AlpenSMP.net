import { Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { replyTo, type KiAction } from "@/lib/alpen/assistant";
import {
  holdMs,
  MASCOT_DEFAULT,
  mascotLine,
  readOrder,
  type Act,
  type MascotSettings,
} from "@/lib/alpen/mascot";
import { DiscordLink, TikTokLink } from "@/components/site/shell";
import { fbGet } from "@/lib/alpen/staff";

type Msg = { role: "bot" | "user"; text: string; actions?: KiAction[] };

const PAGE_QUIPS: Record<string, string[]> = {
  index: ["Frag mich nach der IP oder den Regeln.", "Ich sitz hier, falls du was brauchst."],
  server: [
    "Tipp: Die IP kannst du mit einem Klick kopieren.",
    "Java ohne Port, Bedrock mit 19132.",
  ],
  features: ["Claims, Homes und Voice. Frag einfach."],
  regeln: ["Fair Play ist hier wichtig.", "Unsicher bei einem Mod? Frag mich."],
  guide: ["Die Befehle kann ich dir auch erklären."],
  karte: ["Hier siehst du die Welt. Gerade macht die Karte Pause."],
  community: ["Komm in den Discord.", "Discord ist freiwillig."],
  faq: ["Steht deine Frage nicht dabei? Ich kenn das Regelwerk."],
  kontakt: ["Kurze Frage? Ich antworte. Sonst das Ticket."],
  prefix: [
    "Wähle erst deinen Teamnamen. Danach gestalten wir den Prefix zusammen.",
    "Der Team-Prefix. Nicht dein Spielername.",
  ],
  team: ["Öffentliche Fragen beantworte ich auf den anderen Seiten."],
};

function quipsFor(home: string) {
  return PAGE_QUIPS[home] ?? PAGE_QUIPS.index ?? [];
}

function waveHold() {
  if (typeof window === "undefined") return 1300;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1700 : 1300;
}

// Art. 50 Abs. 1 AI Act kann einen Hinweis verlangen, wenn ein KI-System direkt mit Personen spricht.
// AlpenKI ist eine feste Antworttabelle, kein Sprachmodell. Der Hinweis steht trotzdem sofort im Chat,
// damit niemand eine menschliche Antwort erwartet. Siehe /ki-transparenz.
const STARTER =
  "Ich bin die AlpenKI, ein automatischer Assistent. Frag mich direkt zu Serverbeitritt, Befehlen, Teams, Regeln, Mods, Claims oder Homes. Wenn ich etwas nicht sicher weiss, sage ich es.";

function BotReply({
  text,
  actions,
  scroller,
}: {
  text: string;
  actions?: KiAction[];
  scroller: { current: HTMLDivElement | null };
}) {
  const [count, setCount] = useState(0);
  const done = count >= text.length;
  useEffect(() => {
    if (done) return;
    const id = window.setTimeout(() => setCount((value) => Math.min(text.length, value + 1)), 14);
    return () => window.clearTimeout(id);
  }, [count, done, text]);
  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [count, scroller]);
  return (
    <div className="ki-bot">
      <p>
        {text.slice(0, count)}
        {done ? null : <i className="mascot-caret" />}
      </p>
      {done && actions?.length ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {actions.map((action) =>
            action.href.includes("discord") ? (
              <DiscordLink key={action.label}>{action.label}</DiscordLink>
            ) : action.href.includes("tiktok") ? (
              <TikTokLink key={action.label}>{action.label}</TikTokLink>
            ) : (
              <a key={action.label} className="ki-chip" href={action.href}>
                {action.label}
              </a>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

export function SiteMascot({
  line,
  align = "start",
  inset = false,
  bias,
  home = "index",
}: {
  line: string;
  align?: "start" | "end";
  inset?: boolean;
  bias?: Act;
  home?: string;
}) {
  const spot = useRef<HTMLSpanElement>(null);
  const figureRef = useRef<HTMLIFrameElement>(null);
  const [settings, setSettings] = useState<MascotSettings>(MASCOT_DEFAULT);
  const [act, setAct] = useState<Act>("sit");
  const [chat, setChat] = useState(false);
  const [closing, setClosing] = useState(false);
  const [box, setBox] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);
  const [text, setText] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "bot", text: STARTER }]);
  const [quip, setQuip] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [away, setAway] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [spotPos, setSpotPos] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const sendFigureAction = useCallback((state: Act) => {
    const action =
      state === "wave"
        ? "wave"
        : state === "hop" || state === "pet"
          ? "jump"
          : state === "look" || state === "scratch" || state === "bored"
            ? "think"
            : null;
    if (action)
      figureRef.current?.contentWindow?.postMessage({ type: "alpenki-figur", action }, "*");
  }, []);
  const dragRef = useRef(false);
  const chatRef = useRef(false);
  const awayRef = useRef(false);
  const hiddenRef = useRef(false);
  awayRef.current = away;
  hiddenRef.current = hidden;
  const quipRef = useRef("");
  const lastTouch = useRef(Date.now());
  const logRef = useRef<HTMLDivElement>(null);
  const lockUntil = useRef(0);
  const actRef = useRef<Act>("sit");
  const settingsRef = useRef(settings);
  actRef.current = act;
  settingsRef.current = settings;
  chatRef.current = chat;

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    const pull = () => {
      fbGet<MascotSettings>("mascotSettings")
        .then((value) => {
          if (value && typeof value === "object") setSettings({ ...MASCOT_DEFAULT, ...value });
        })
        .catch(() => {});
    };
    pull();
    const id = window.setInterval(pull, 20000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onOrder = (event: Event) => {
      const detail = (event as CustomEvent<Act | "auto">).detail;
      if (detail === "auto") {
        lockUntil.current = 0;
        setAct("stand");
        return;
      }
      if (detail) {
        setAct(detail);
        lockUntil.current = Date.now() + holdMs(detail) + 5000;
      }
    };
    const onOpen = () => openChat();
    window.addEventListener("alpen-mascot-order", onOrder);
    window.addEventListener("alpen-open-ki", onOpen);
    return () => {
      window.removeEventListener("alpen-mascot-order", onOrder);
      window.removeEventListener("alpen-open-ki", onOpen);
    };
  }, []);

  useEffect(() => {
    const ordered = readOrder(settings.order);
    if (settings.mode === "auto") {
      if (ordered && ordered !== "auto") setAct(ordered);
      return;
    }
    if (settings.mode === "custom") {
      setAct(ordered && ordered !== "auto" ? ordered : "stand");
      return;
    }
    if (settings.mode === "interactive" || settings.mode === "idle" || settings.mode === "stand") {
      setAct("sit");
      return;
    }
    setAct(settings.mode);
  }, [settings.mode, settings.order]);

  useEffect(() => {
    sendFigureAction(act);
  }, [act, sendFigureAction]);

  useEffect(() => {
    setHidden(window.localStorage.getItem("alpen-mascot-hidden") === "1");
  }, []);

  useEffect(() => {
    if (window.sessionStorage.getItem("alpen-waved") === "1") return;
    window.sessionStorage.setItem("alpen-waved", "1");
    setAct("wave");
    const id = window.setTimeout(
      () => setAct((current) => (current === "wave" ? "sit" : current)),
      waveHold(),
    );
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || target.closest(".thought") || target.closest(".mascot-dock")) return;
      if (target.matches("input, textarea, select")) setAway(true);
    };
    const onBlur = () => setAway(false);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    const viewport = window.visualViewport;
    const onResize = () => {
      if (!viewport) return;
      setAway(window.innerHeight - viewport.height > 140);
    };
    viewport?.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      viewport?.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    let timer = 0;
    let stopped = false;
    const plan = () => {
      const wait = fine ? 12000 + Math.random() * 8000 : 30000 + Math.random() * 30000;
      timer = window.setTimeout(() => {
        if (stopped) return;
        const mode = settingsRef.current.mode;
        const ordered = readOrder(settingsRef.current.order);
        const current = actRef.current;
        if (
          mode === "auto" &&
          !ordered &&
          !chatRef.current &&
          !dragRef.current &&
          !awayRef.current &&
          Date.now() >= lockUntil.current
        ) {
          const idleFor = Date.now() - lastTouch.current;
          if (fine && idleFor > 40000 && idleFor < 80000 && current === "sit") {
            setAct("wave");
            window.setTimeout(
              () => setAct((value) => (value === "wave" ? "sit" : value)),
              waveHold(),
            );
          } else if (idleFor > (fine ? 80000 : 70000) && current !== "sleep" && current !== "wave")
            setAct("sleep");
          else if (current === "sit" && (fine || Math.random() < 0.35)) {
            const extra =
              (["look", "scratch", "scarf"] as Act[])[Math.floor(Math.random() * 3)] ?? "look";
            setAct(extra);
            window.setTimeout(() => {
              if (["look", "scratch", "scarf"].includes(actRef.current)) setAct("sit");
            }, 1600);
          }
        }
        plan();
      }, wait);
    };
    plan();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const lines = [line, ...quipsFor(home)].filter(
      (item, index, all) => item && all.indexOf(item) === index,
    );
    const pick = () => {
      const choices = lines.filter((item) => item !== quipRef.current);
      const next = choices[Math.floor(Math.random() * choices.length)] ?? lines[0];
      quipRef.current = next ?? "";
      return next ?? null;
    };
    if (!fine) {
      if (window.sessionStorage.getItem("alpen-quip-once") === "1") return;
      window.sessionStorage.setItem("alpen-quip-once", "1");
      const id = window.setTimeout(() => {
        if (chatRef.current || awayRef.current || hiddenRef.current) return;
        window.sessionStorage.setItem("alpen-quip-once", "1");
        setQuip(pick());
        window.setTimeout(() => setQuip(null), 4500);
      }, 2300);
      return () => window.clearTimeout(id);
    }
    let timer = 0;
    let hide = 0;
    let stopped = false;
    const later = () => {
      const wait = 45000 + Math.random() * 45000;
      timer = window.setTimeout(() => {
        if (stopped) return;
        if (!chatRef.current && !awayRef.current && !dragRef.current && !hiddenRef.current) {
          const next = pick();
          setQuip(next);
          hide = window.setTimeout(() => setQuip(null), 4500);
        }
        later();
      }, wait);
    };
    later();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(hide);
    };
  }, [home, line]);

  function place() {
    const node = spot.current;
    if (!node) return;
    const margin = 8;
    const rect = node.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const narrow = vw <= 760 || !window.matchMedia("(pointer: fine)").matches;
    const width = Math.min(420, vw - margin * 2);
    const left = Math.max(
      margin,
      Math.min(rect.left + rect.width / 2 - width / 2, vw - width - margin),
    );
    if (narrow) {
      setBox({
        left: margin,
        width: Math.max(160, vw - margin * 2),
        bottom: margin,
        maxHeight: Math.max(160, vh - margin * 2),
      });
      return;
    }
    if (rect.top < vh / 2) {
      const top = Math.max(margin, Math.min(rect.bottom + margin, vh - margin - 96));
      setBox({ left, width, top, maxHeight: Math.max(96, vh - top - margin) });
      return;
    }
    const bottom = Math.max(margin, Math.min(vh - rect.top + margin, vh - margin - 96));
    setBox({ left, width, bottom, maxHeight: Math.max(96, vh - bottom - margin) });
  }

  function openChat() {
    lastTouch.current = Date.now();
    setClosing(false);
    setChat(true);
    setQuip(null);
    if (actRef.current === "sleep") setAct("sit");
    else {
      setAct("wave");
      window.setTimeout(
        () => setAct((current) => (current === "wave" ? "sit" : current)),
        waveHold(),
      );
    }
    place();
  }

  function closeChat() {
    setClosing(true);
    window.setTimeout(() => {
      setChat(false);
      setClosing(false);
      if (settingsRef.current.mode === "auto" && !readOrder(settingsRef.current.order))
        setAct("sit");
    }, 320);
  }

  function onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || event.pointerType !== "mouse") return;
    const node = event.currentTarget;
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    dragRef.current = false;
    lastTouch.current = Date.now();
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - event.clientX, ev.clientY - event.clientY) > 4) {
        dragRef.current = true;
        setDragging(true);
      }
      const x = ev.clientX - width * 0.5;
      const y = ev.clientY - height * 0.22;
      setSpotPos({
        x: Math.min(window.innerWidth - 28, Math.max(-width + 36, x)),
        y: Math.min(window.innerHeight - 24, Math.max(-8, y)),
      });
      if (chatRef.current) requestAnimationFrame(() => place());
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDragging(false);
      if (dragRef.current) {
        lastTouch.current = Date.now();
        setAct("sit");
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function pet() {
    const mode = settingsRef.current.mode;
    const ordered = readOrder(settingsRef.current.order);
    if (mode !== "auto" && mode !== "interactive") return;
    if (ordered && ordered !== "auto") return;
    if (actRef.current === "sleep" || dragRef.current) return;
    lastTouch.current = Date.now();
    setAct("pet");
    window.setTimeout(() => {
      if (actRef.current === "pet") setAct("sit");
    }, 1400);
  }

  function send(raw?: string) {
    const q = (raw ?? text).trim();
    if (!q) return;
    const intent = readOrder(q);
    if (intent) window.dispatchEvent(new CustomEvent("alpen-mascot-order", { detail: intent }));
    const asked = /[?]|\b(was|wie|wo|wann|darf|gibt|regel|ip|mod|home|tpa|wer|welche)\b/i.test(q);
    const reply =
      intent && !asked ? { text: mascotLine(intent), actions: [] as KiAction[] } : replyTo(q);
    setText("");
    setMsgs((list) => [
      ...list,
      { role: "user", text: q },
      { role: "bot", text: reply.text, actions: reply.actions },
    ]);
    lastTouch.current = Date.now();
  }

  useEffect(() => {
    if (!chat) return;
    place();
  }, [chat, spotPos]);

  useEffect(() => {
    if (!chat) return;
    const onMove = () => place();
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [chat]);

  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [msgs, chat]);

  function hideMascot() {
    window.localStorage.setItem("alpen-mascot-hidden", "1");
    setHidden(true);
  }

  if (hidden) {
    const restore = !portalReady
      ? null
      : createPortal(
          <button
            type="button"
            className="mascot-restore"
            onClick={() => {
              window.localStorage.removeItem("alpen-mascot-hidden");
              setHidden(false);
            }}
          >
            AlpenKI
          </button>,
          document.body,
        );
    return inset ? restore : <div className="shell">{restore}</div>;
  }

  const mascot = (
    <div
      className={`mascot-dock ${away ? "is-away" : ""}`}
      style={
        spotPos ? { left: spotPos.x, top: spotPos.y, right: "auto", bottom: "auto" } : undefined
      }
    >
      <button type="button" className="mascot-hide" onClick={hideMascot}>
        Ausblenden
      </button>
      {quip && !chat && !away ? (
        <button
          type="button"
          className={`mascot-quip ${(spotPos?.y ?? 10_000) < (typeof window === "undefined" ? 800 : window.innerHeight) / 2 ? "is-below" : ""}`}
          onClick={() => setQuip(null)}
        >
          {quip}
        </button>
      ) : null}
      <button
        type="button"
        className={`mascot-unit ${dragging ? "is-drag" : ""}`}
        aria-label="AlpenKI öffnen"
        onPointerDown={onPointerDown}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") pet();
        }}
        onClick={(event) => {
          if (dragRef.current) {
            dragRef.current = false;
            event.preventDefault();
            return;
          }
          lastTouch.current = Date.now();
          if (actRef.current === "sleep") {
            setAct("sit");
            return;
          }
          openChat();
        }}
      >
        <span className={`mascot-stage ${chat ? "is-chat" : ""}`} ref={spot}>
          {act === "pet" ? (
            <span className="hearts" aria-hidden="true">
              ♥
            </span>
          ) : null}
          <iframe
            ref={figureRef}
            className="mascot-3d-frame"
            src="/alpenki-companion.html"
            title="AlpenKI"
            loading="eager"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts"
            tabIndex={-1}
            aria-hidden="true"
            onLoad={() => sendFigureAction(act)}
          />
        </span>
      </button>
      {chat && box && typeof document !== "undefined"
        ? createPortal(
            <section
              className={`thought ${closing ? "is-closing" : ""} ${box.top != null ? "is-below" : ""}`}
              style={{
                left: box.left,
                width: box.width,
                maxHeight: box.maxHeight,
                top: box.top,
                bottom: box.top == null ? box.bottom : undefined,
              }}
              role="dialog"
              aria-label="AlpenKI, automatischer Assistent, kein Mensch"
            >
              <header className="flex items-center justify-between border-b border-line px-4 py-3">
                <div>
                  <p className="text-sm font-semibold">AlpenKI</p>
                  <p className="text-xs text-muted">Automatischer Assistent, kein Mensch.</p>
                </div>
                <button
                  type="button"
                  className="grid size-9 place-items-center text-muted"
                  aria-label="Schließen"
                  onClick={closeChat}
                >
                  <X className="size-4" />
                </button>
              </header>
              <div ref={logRef} className="flex max-h-80 flex-col gap-3 overflow-y-auto px-4 py-4">
                {msgs.map((msg, i) =>
                  msg.role === "user" ? (
                    <div key={i} className="ki-user">
                      <p>{msg.text}</p>
                    </div>
                  ) : (
                    <BotReply key={i} text={msg.text} actions={msg.actions} scroller={logRef} />
                  ),
                )}
              </div>
              <form
                className="flex gap-2 border-t border-line p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  send();
                }}
              >
                <input
                  className="field"
                  value={text}
                  maxLength={200}
                  placeholder="Frag mich oder sag: setz dich"
                  aria-label="Nachricht eingeben"
                  onChange={(e) => setText(e.target.value)}
                />
                <button
                  type="submit"
                  className="grid size-11 shrink-0 place-items-center rounded-md bg-brand text-fg"
                  aria-label="Senden"
                >
                  <Send className="size-4" />
                </button>
              </form>
            </section>,
            document.body,
          )
        : null}
    </div>
  );
  const unit = typeof document === "undefined" ? null : createPortal(mascot, document.body);

  if (inset) return portalReady ? unit : null;
  return <div className="shell">{portalReady ? unit : null}</div>;
}
