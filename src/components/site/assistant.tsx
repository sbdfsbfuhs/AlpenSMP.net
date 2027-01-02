import { Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { replyTo, type KiAction } from "@/lib/alpen/assistant";
import type { MascotAction, MascotPeek } from "@/lib/alpen/mascot-peek";
import "@/lib/alpen/mascot-peek/mascot-peek.css";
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

function ThinkingDots({ chat = false }: { chat?: boolean }) {
  return (
    <span
      className={`mascot-thinking-dots ${chat ? "ki-thinking-dots" : ""}`}
      aria-hidden="true"
    >
      <i />
      <i />
      <i />
    </span>
  );
}

export function SiteMascot(
  { inset = false }: {
    line: string;
    align?: "start" | "end";
    inset?: boolean;
    bias?: Act;
    home?: string;
  },
) {
  const spot = useRef<HTMLDivElement>(null);
  const peekRef = useRef<MascotPeek | null>(null);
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
  const [thinking, setThinking] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [away, setAway] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [spotPos, setSpotPos] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [peekFailed, setPeekFailed] = useState(false);
  const sendFigureAction = useCallback((state: Act) => {
    const action: MascotAction | null =
      state === "wave"
        ? "wave"
        : state === "hop" || state === "pet"
          ? "jump"
          : state === "look" || state === "scratch" || state === "bored"
            ? "think"
            : null;
    if (action) peekRef.current?.play(action);
  }, []);
  const dragRef = useRef(false);
  const sendingRef = useRef(false);
  const chatRef = useRef(false);
  const awayRef = useRef(false);
  awayRef.current = away;
  const openRef = useRef<() => void>(() => {});
  const hideRef = useRef<() => void>(() => {});
  const petRef = useRef<() => void>(() => {});
  const lastTouch = useRef(Date.now());
  const logRef = useRef<HTMLDivElement>(null);
  const lockUntil = useRef(0);
  const actRef = useRef<Act>("sit");
  const settingsRef = useRef(settings);
  actRef.current = act;
  settingsRef.current = settings;
  chatRef.current = chat;

  const place = useCallback(() => {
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
      const isAway = awayRef.current;
      const bottom = isAway ? margin : Math.max(margin, vh - rect.top + margin);
      const maxHeight = isAway
        ? vh - margin * 2
        : Math.max(160, Math.min(vh - bottom - margin, rect.top - margin * 2));
      setBox({
        left: margin,
        width: Math.max(160, vw - margin * 2),
        bottom,
        maxHeight,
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
  }, []);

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
    const onOpen = () => openRef.current();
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
    if (!portalReady || hidden) return;
    const parent = spot.current;
    if (!parent) return;

    let cancelled = false;
    let peek: MascotPeek | null = null;
    let figure: HTMLButtonElement | null = null;
    let onFigureEnter: ((event: PointerEvent) => void) | null = null;
    let onPointerDown: ((event: PointerEvent) => void) | null = null;
    let stopDrag: (() => void) | null = null;
    let idleCallback = 0;
    let idleTimeout = 0;
    setPeekFailed(false);

    const start = () => {
      if (cancelled || !parent.isConnected) return;
      void import("@/lib/alpen/mascot-peek")
        .then(({ createMascotPeek, MASCOT_LINES }) => {
          if (cancelled || !parent.isConnected) return;

          try {
            peek = createMascotPeek({
              parent,
              lines: MASCOT_LINES,
              onOpen: () => {
                if (dragRef.current) {
                  dragRef.current = false;
                  return;
                }
                openRef.current();
              },
              onHide: () => hideRef.current(),
            });
            peekRef.current = peek;
            if (awayRef.current) peek.setAway(true);
            if (chatRef.current) peek.setChatOpen(true);
            sendFigureAction(actRef.current);

            figure = parent.querySelector<HTMLButtonElement>(".mascot-peek-figure");
            if (figure) {
              onFigureEnter = (event) => {
                if (event.pointerType === "mouse") petRef.current();
              };
              figure.addEventListener("pointerenter", onFigureEnter);
            }

            onPointerDown = (event) => {
              if (event.button !== 0 || event.pointerType !== "mouse") return;
              const target = event.target;
              if (!(target instanceof Element)) return;
              const node = target.closest<HTMLButtonElement>(".mascot-peek-figure");
              if (!node) return;

              const width = node.offsetWidth;
              const height = node.offsetHeight;
              const startX = event.clientX;
              const startY = event.clientY;
              dragRef.current = false;
              lastTouch.current = Date.now();

              const move = (moveEvent: PointerEvent) => {
                if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 4) {
                  dragRef.current = true;
                  setDragging(true);
                }
                const x = moveEvent.clientX - width * 0.5;
                const y = moveEvent.clientY - height * 0.22;
                setSpotPos({
                  x: Math.min(window.innerWidth - 28, Math.max(-width + 36, x)),
                  y: Math.min(window.innerHeight - 24, Math.max(-8, y)),
                });
                if (chatRef.current) requestAnimationFrame(() => place());
              };
              const stop = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", end);
                window.removeEventListener("pointercancel", end);
                stopDrag = null;
              };
              const end = () => {
                stop();
                setDragging(false);
                if (dragRef.current) {
                  lastTouch.current = Date.now();
                  setAct("sit");
                }
              };

              stopDrag?.();
              stopDrag = stop;
              window.addEventListener("pointermove", move);
              window.addEventListener("pointerup", end);
              window.addEventListener("pointercancel", end);
            };
            parent.addEventListener("pointerdown", onPointerDown);
          } catch (error) {
            console.error("AlpenKI-Figur konnte nicht gestartet werden.", error);
            setPeekFailed(true);
          }
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          console.error("AlpenKI-Figur konnte nicht geladen werden.", error);
          setPeekFailed(true);
        });
    };
    const requestIdle = window.requestIdleCallback;
    if (typeof requestIdle === "function") {
      idleCallback = requestIdle.call(window, start, { timeout: 1500 });
    } else {
      idleTimeout = window.setTimeout(start, 250);
    }

    return () => {
      cancelled = true;
      if (idleCallback) window.cancelIdleCallback(idleCallback);
      if (idleTimeout) window.clearTimeout(idleTimeout);
      if (onPointerDown) parent.removeEventListener("pointerdown", onPointerDown);
      if (figure && onFigureEnter) figure.removeEventListener("pointerenter", onFigureEnter);
      stopDrag?.();
      peek?.dispose();
      if (peekRef.current === peek) peekRef.current = null;
    };
  }, [hidden, place, portalReady, sendFigureAction]);

  useEffect(() => {
    peekRef.current?.setAway(away);
    peekRef.current?.setChatOpen(chat);
  }, [away, chat]);

  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || target.closest(".thought") || target.closest(".mascot-peek-mount")) return;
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

  function openChat() {
    lastTouch.current = Date.now();
    setClosing(false);
    setChat(true);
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
    if (!q || sendingRef.current) return;
    const intent = readOrder(q);
    if (intent) window.dispatchEvent(new CustomEvent("alpen-mascot-order", { detail: intent }));
    const asked = /[?]|\b(was|wie|wo|wann|darf|gibt|regel|ip|mod|home|tpa|wer|welche)\b/i.test(q);
    sendingRef.current = true;
    setThinking(true);
    setText("");
    setMsgs((list) => [
      ...list,
      { role: "user", text: q },
    ]);
    lastTouch.current = Date.now();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const reply =
          intent && !asked ? { text: mascotLine(intent), actions: [] as KiAction[] } : replyTo(q);
        setMsgs((list) => [...list, { role: "bot", text: reply.text, actions: reply.actions }]);
        sendingRef.current = false;
        setThinking(false);
      });
    });
  }

  useEffect(() => {
    if (!chat) return;
    place();
  }, [chat, place, spotPos, away]);

  useEffect(() => {
    if (!chat) return;
    const onMove = () => place();
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [chat, place]);

  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [msgs, chat]);

  function hideMascot() {
    window.localStorage.setItem("alpen-mascot-hidden", "1");
    setHidden(true);
  }

  openRef.current = openChat;
  hideRef.current = hideMascot;
  petRef.current = pet;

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
      className={`mascot-peek-mount ${dragging ? "is-drag" : ""}`}
      ref={spot}
      style={
        spotPos ? { left: spotPos.x, top: spotPos.y, right: "auto", bottom: "auto" } : undefined
      }
    >
      {peekFailed ? (
        <div className="mascot-peek-fallback" role="group" aria-label="AlpenKI">
          <button type="button" onClick={() => openRef.current()}>
            AlpenKI öffnen
          </button>
          <button type="button" onClick={() => hideRef.current()}>
            Ausblenden
          </button>
        </div>
      ) : null}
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
                {thinking ? (
                  <div className="ki-bot" role="status" aria-label="AlpenKI denkt nach">
                    <ThinkingDots chat />
                  </div>
                ) : null}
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
