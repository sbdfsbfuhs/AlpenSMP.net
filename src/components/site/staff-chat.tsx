import { useEffect, useRef, useState, type FormEvent } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { MessageSquareText, MoreHorizontal, Pin, Send, Smile } from "lucide-react";
import { StaffProfileAvatar } from "@/components/site/staff-profile-avatar";
import {
  fbGet,
  fbPush,
  fbRemove,
  isStaffProfileAvatar,
  isStaffProfileColor,
  isValidMinecraftUsername,
  type StaffProfile,
  type StaffSession,
} from "@/lib/alpen/staff";
import { SecurityDenied, SecurityDown, securityJson } from "@/lib/alpen/security";
import { staffMinecraftNameFromConsent } from "@/lib/alpen/staff-consent";
import { addHiddenMessageId, insertChatEmoji, parseHiddenMessageIds } from "@/lib/alpen/staff-chat-state";

const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;

type Msg = { by?: string; text?: string; ts?: number };
type Wire = Msg & { id?: string };
const EMOJI_CHOICES = ["😀", "😅", "😂", "😍", "❤️", "👍", "👀", "🙌", "🎉", "🔥"];

export function StaffChat({ user, team = true, builder = false, dock = false }: { user: StaffSession; team?: boolean; builder?: boolean; dock?: boolean }) {
  const rooms = [
    ...(team ? [{ path: "chats/team", title: "Team" }] : []),
    ...(builder ? [{ path: "chats/builder", title: "Builder" }] : []),
  ];
  const [path, setPath] = useState(rooms[0]?.path || "chats/team");
  const active = rooms.find((room) => room.path === path) || rooms[0];
  if (!active) return null;
  return (
    <div className={`staff-chat-shell flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-bg ${dock ? "h-full" : "h-[min(72vh,740px)]"}`}>
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-fg">{active.title}</h2>
          <p className="text-xs text-muted">AlpenSMP-Teamchat</p>
        </div>
        {rooms.length > 1 ? (
          <div className="flex shrink-0 gap-1 rounded-xl border border-line bg-bg-raised p-1" role="group" aria-label="Chat auswählen">
            {rooms.map((room) => (
              <button
                key={room.path}
                type="button"
                aria-pressed={room.path === active.path}
                className={`min-h-9 rounded-lg px-3 text-sm transition-colors ${room.path === active.path ? "bg-brand/15 text-fg" : "text-muted hover:bg-bg hover:text-fg"}`}
                onClick={() => setPath(room.path)}
              >
                {room.title}
              </button>
            ))}
          </div>
        ) : null}
      </header>
      <ChatThread key={active.path} path={active.path} user={user} />
    </div>
  );
}

function roomOf(path: string) {
  return path.endsWith("builder") ? "builder" : "team";
}

function ChatThread({ path, user }: { path: string; user: StaffSession }) {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [remote, setRemote] = useState<Wire[]>([]);
  const [remotePin, setRemotePin] = useState<Msg | null>(null);
  const [chatProfiles, setChatProfiles] = useState<Record<string, StaffProfile>>({});
  const [hint, setHint] = useState("Verbinden…");
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [localError, setLocalError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Wire | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(0);
  const room = roomOf(path);
  const storageKey = `alpen-staff-chat-hidden-v1:${encodeURIComponent(user.username)}:${room}`;
  const profileFetchedAt = useRef(new Map<string, number>());
  const recentAuthors = [
    user.username,
    ...remote
      .slice(-60)
      .reverse()
      .map((item) => item.by)
      .filter((name): name is string => typeof name === "string" && /^[A-Za-z0-9_]{3,16}$/.test(name)),
  ];
  const profileLookupKey = Array.from(new Set(recentAuthors)).slice(0, 20).sort().join("\u001f");

  useEffect(() => {
    setHiddenIds([]);
    setLocalError("");
    try {
      setHiddenIds(parseHiddenMessageIds(window.localStorage.getItem(storageKey)));
    } catch (error) {
      console.error("[Staff Chat] CHAT-LOCAL-001: Ausblendungen konnten nicht geladen werden.", error);
      setLocalError("Ausgeblendete Nachrichten konnten nicht geladen werden.");
    }
  }, [storageKey]);

  useEffect(() => {
    const input = composer.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 112)}px`;
    input.style.overflowY = input.scrollHeight > 112 ? "auto" : "hidden";
  }, [text]);

  useEffect(() => {
    let stop = false;
    let pulling = false;
    async function pull() {
      if (pulling) return;
      pulling = true;
      try {
        const messages = room === "builder"
          ? firebaseMessages(await fbGet<Record<string, Wire>>("chats/builder"))
          : (await securityJson<{ messages?: Wire[] }>(`/api/chat/${room}`)).messages;
        const nextPin = room === "team" ? await securityJson<Msg>("/api/chat/pin") : null;
        if (stop) return;
        setRemote(Array.isArray(messages) ? messages : []);
        setRemotePin(nextPin);
        setHint("Verbunden");
      } catch (err) {
        if (!stop) setHint(chatError(err));
      } finally {
        pulling = false;
      }
    }
    void pull();
    const timer = window.setInterval(() => void pull(), 4000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [room]);

  useEffect(() => {
    let stop = false;
    const usernames = profileLookupKey.split("\u001f").filter(Boolean);

    async function refreshProfiles(force = false) {
      const now = Date.now();
      const namesToFetch = usernames.filter((name) =>
        force || now - (profileFetchedAt.current.get(name) || 0) >= 60_000,
      );
      if (!namesToFetch.length) return;
      const fetched = await Promise.all(namesToFetch.map(async (name) => {
        try {
          const chatProfile = await fbGet<StaffProfile>(
            `staffChatProfiles/${encodeURIComponent(name)}`,
          );
          const consentedMinecraftName = user.role === "owner"
            ? staffMinecraftNameFromConsent(
                await fbGet<unknown>(`staffUsers/${encodeURIComponent(name)}/activityConsent`),
              )
            : undefined;
          const canReadFullDirectory =
            user.role !== "builder" &&
            user.role !== "buildmanager" &&
            user.role !== "streamer";
          const profile = chatProfile || (canReadFullDirectory || name === user.username
            ? await fbGet<StaffProfile>(`staffDirectory/${encodeURIComponent(name)}`)
            : null);
          const minecraftName = isValidMinecraftUsername(profile?.minecraftName)
            ? profile.minecraftName
            : consentedMinecraftName;
          return [
            name,
            profile || minecraftName
              ? {
                  displayName: typeof profile?.displayName === "string" ? profile.displayName : undefined,
                  profileColor: isStaffProfileColor(profile?.profileColor) ? profile.profileColor : undefined,
                  avatarData: isStaffProfileAvatar(profile?.avatarData) ? profile.avatarData : undefined,
                  minecraftName,
                }
              : null,
          ] as const;
        } catch (error) {
          console.error(`[Staff Chat] PROFILE-CHAT-001: Profil für ${name} konnte nicht geladen werden.`, error);
          return null;
        }
      }));
      if (stop) return;

      const activeNames = new Set(usernames);
      setChatProfiles((current) => {
        const next = Object.fromEntries(
          Object.entries(current).filter(([name]) => activeNames.has(name)),
        ) as Record<string, StaffProfile>;
        for (const result of fetched) {
          if (!result) continue;
          const [name, profile] = result;
          if (profile) next[name] = profile;
          else delete next[name];
        }
        return next;
      });
      for (const result of fetched) {
        if (result) profileFetchedAt.current.set(result[0], Date.now());
      }
    }

    void refreshProfiles();
    const timer = window.setInterval(() => void refreshProfiles(true), 60_000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [profileLookupKey, user.role, user.username]);

  const list = remote
    .filter((item) => (item.ts || 0) >= Date.now() - TWO_WEEKS)
    .map((item, index) => [item.id || `oracle-${item.ts || index}`, item] as [string, Wire])
    .sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0))
    .filter(([id]) => !hiddenIds.includes(id));
  const pinned = remotePin?.text ? remotePin : null;

  useEffect(() => {
    const el = box.current;
    if (el && stick.current) {
      el.scrollTop = el.scrollHeight;
      setAway(0);
    } else if (!stick.current) {
      setAway((count) => count + 1);
    }
  }, [list.length, path]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const msg = text.trim();
    if (!msg) return;
    stick.current = true;
    setSending(true);
    setHint("Sende…");
    try {
      const saved = room === "builder"
        ? await pushBuilderMessage(user.username, msg.slice(0, 800))
        : await securityJson<Wire>(`/api/chat/${room}`, {
            method: "POST",
            body: JSON.stringify({ text: msg.slice(0, 800) }),
          });
      setRemote((current) => [...current, saved]);
      setText("");
      setHint("Verbunden");
    } catch (err) {
      setHint(chatError(err));
    } finally {
      setSending(false);
    }
  }

  async function removeMessage(message: Wire) {
    if (!message.id) return;
    try {
      if (room === "builder") {
        await fbRemove(`chats/builder/${encodeURIComponent(message.id)}`);
      } else {
        await securityJson(`/api/chat/${room}/${encodeURIComponent(message.id)}`, { method: "DELETE" });
      }
      setRemote((current) => current.filter((item) => item.id !== message.id));
      setHint("Verbunden");
      setDeleteTarget(null);
      setDeleteError("");
    } catch (err) {
      const message = chatError(err);
      setHint(message);
      setDeleteError(message);
    } finally {
      setDeletePending(false);
    }
  }

  function hideForMe(id: string) {
    try {
      const next = addHiddenMessageId(hiddenIds, id);
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      setHiddenIds(next);
      setActionNotice("Nachricht auf diesem Gerät ausgeblendet");
      setLocalError("");
    } catch (error) {
      console.error("[Staff Chat] CHAT-LOCAL-002: Nachricht konnte nicht ausgeblendet werden.", error);
      setLocalError("Nachricht konnte auf diesem Gerät nicht ausgeblendet werden.");
    }
  }

  function insertEmoji(emoji: string) {
    const input = composer.current;
    const start = input?.selectionStart ?? text.length;
    const end = input?.selectionEnd ?? text.length;
    const insertion = insertChatEmoji(text, emoji, start, end);
    if (!insertion) {
      setHint("Die Nachricht ist auf 800 Zeichen begrenzt.");
      return;
    }
    setText(insertion.text);
    setEmojiOpen(false);
    window.requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(insertion.cursor, insertion.cursor);
    });
  }

  async function removePin() {
    try {
      await securityJson("/api/chat/pin", { method: "DELETE" });
      setRemotePin(null);
      setHint("Verbunden");
    } catch (err) {
      setHint(chatError(err));
    }
  }

  async function savePin(event: FormEvent) {
    event.preventDefault();
    const next = draft.trim().slice(0, 160);
    if (!next) return;
    try {
      const saved = await securityJson<Msg>("/api/chat/pin", {
        method: "PUT",
        body: JSON.stringify({ text: next }),
      });
      setRemotePin(saved);
      setDraft("");
      setPinOpen(false);
      setHint("Verbunden");
    } catch (err) {
      setHint(chatError(err));
    }
  }

  return (
    <>
      <p className={`border-b border-line px-3 py-1 text-xs ${hint === "Verbunden" ? "text-muted" : "text-ember"}`} role="status">
        {hint}
      </p>
      {localError ? <p className="border-b border-line px-3 py-1 text-xs text-ember" role="status">{localError}</p> : null}
      <p className="sr-only" role="status" aria-live="polite">{actionNotice}</p>
      {pinned?.text ? (
        <div className="flex gap-3 border-b border-line bg-bg-raised px-4 py-3 text-sm">
          <Pin size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted">Angepinnt</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-fg">{pinned.text}</p>
          {user.role === "owner" ? (
            <button
              type="button"
              className="mt-2 min-h-8 text-xs text-muted underline underline-offset-4 hover:text-fg"
              onClick={() => void removePin()}
            >
              Lösen
            </button>
          ) : null}
          </div>
        </div>
      ) : null}
      <div className="relative min-h-0 flex-1">
        <div
          ref={box}
          role="log"
          aria-label="Nachrichtenverlauf"
          aria-live="polite"
          className="absolute inset-0 space-y-1 overflow-y-auto bg-bg px-3 py-3 sm:px-4"
          onScroll={(event) => {
            const el = event.currentTarget;
            const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            stick.current = near;
            if (near) setAway(0);
          }}
        >
          {list.map(([key, item], index) => {
            const prev = list[index - 1]?.[1];
            const mine = item.by === user.username;
            const showDay = !prev || dayKey(prev.ts) !== dayKey(item.ts);
            const grouped = Boolean(prev && !showDay && prev.by === item.by);
            const messageId = item.id;
            const author = item.by || "?";
            const profile = author === user.username ? { ...chatProfiles[author], ...user } : chatProfiles[author];
            const accent = isStaffProfileColor(profile?.profileColor) ? profile.profileColor : "#e1062c";
            const timestamp = typeof item.ts === "number" && Number.isFinite(item.ts) ? item.ts : undefined;
            return (
              <div key={key}>
                {showDay ? (
                  <div className="mx-auto flex w-full max-w-2xl items-center gap-3 py-3">
                    <span className="h-px flex-1 bg-line" />
                    <span className="rounded-full border border-line bg-bg-raised px-3 py-1 text-xs text-muted">{dayLabel(item.ts)}</span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                ) : null}
                <div className={`group flex min-w-0 ${mine ? "justify-end" : "justify-start"} ${grouped ? "mt-1" : "mt-3"}`}>
                  <div className={`flex max-w-[88%] items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                    {!grouped ? (
                      <StaffProfileAvatar
                        username={author}
                        minecraftName={profile?.minecraftName}
                        avatarData={profile?.avatarData}
                        color={accent}
                        className="size-8 text-[10px]"
                      />
                    ) : (
                      <span className="size-8 shrink-0" />
                    )}
                    <div className={`min-w-0 rounded-2xl border px-3 py-2 text-sm ${mine ? "rounded-br-md border-brand/20 bg-brand/10" : "rounded-bl-md border-line bg-bg-raised"}`}>
                      {!mine && !grouped ? (
                        <p className="mb-1 text-xs font-medium text-muted">
                          {profile?.displayName || author}
                        </p>
                      ) : null}
                      <p className="whitespace-pre-wrap break-words text-fg">{item.text}</p>
                      <div className="mt-1 flex items-center justify-end gap-1 text-[11px] tabular-nums text-muted">
                        <time dateTime={timestamp ? new Date(timestamp).toISOString() : undefined}>{clock(timestamp)}</time>
                        {messageId ? (
                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger asChild>
                              <button
                                type="button"
                                className="rounded-md p-1 text-muted opacity-100 transition-opacity hover:bg-bg hover:text-fg focus-visible:opacity-100 sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                                aria-label="Nachrichtaktionen öffnen"
                              >
                                <MoreHorizontal size={16} aria-hidden="true" />
                              </button>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal>
                              <DropdownMenu.Content
                                align={mine ? "end" : "start"}
                                sideOffset={4}
                                className="z-[80] min-w-48 rounded-lg border border-line bg-bg-raised p-1 text-sm"
                              >
                                <DropdownMenu.Item
                                  className="flex min-h-10 cursor-pointer items-center rounded-md px-3 text-fg outline-none hover:bg-bg focus:bg-bg"
                                  onSelect={() => hideForMe(messageId)}
                                >
                                  Auf diesem Gerät ausblenden
                                </DropdownMenu.Item>
                                {user.role === "owner" ? (
                                  <>
                                    <DropdownMenu.Separator className="my-1 h-px bg-line" />
                                    <DropdownMenu.Item
                                      className="flex min-h-10 cursor-pointer items-center rounded-md px-3 text-ember outline-none hover:bg-bg focus:bg-bg"
                                      onSelect={() => {
                                        setDeleteError("");
                                        setDeleteTarget(item);
                                      }}
                                    >
                                      Für alle löschen
                                    </DropdownMenu.Item>
                                  </>
                                ) : null}
                              </DropdownMenu.Content>
                            </DropdownMenu.Portal>
                          </DropdownMenu.Root>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {!list.length ? (
            <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 px-6 text-center">
              <MessageSquareText size={18} strokeWidth={1.5} className="text-muted" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-fg">Hier ist es noch ruhig</p>
                <p className="mt-1 text-sm text-muted">Schreib die erste Nachricht in {activeRoomLabel(path)}.</p>
              </div>
            </div>
          ) : null}
        </div>
        {away > 0 ? (
          <button
            type="button"
            className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-lg border border-line bg-bg-raised px-3 py-2 text-sm text-fg hover:bg-bg"
            onClick={() => {
              stick.current = true;
              if (box.current) box.current.scrollTop = box.current.scrollHeight;
              setAway(0);
            }}
          >
            {away} neue {away === 1 ? "Nachricht" : "Nachrichten"}
          </button>
        ) : null}
      </div>
      {path === "chats/team" && user.role === "owner" ? (
        pinOpen ? (
          <form className="flex gap-2 border-t border-line px-3 py-2" onSubmit={(event) => void savePin(event)}>
            <input className="field min-w-0" aria-label="Angeheftete Nachricht" placeholder="Hinweis zum Anpinnen" value={draft} maxLength={160} onChange={(e) => setDraft(e.target.value)} />
            <button className="btn-ghost shrink-0" type="submit">
              Anpinnen
            </button>
            <button className="btn-ghost shrink-0" type="button" onClick={() => setPinOpen(false)}>
              Abbrechen
            </button>
          </form>
        ) : (
          <div className="border-t border-line px-3 py-1">
            <button type="button" className="min-h-9 text-xs text-muted underline underline-offset-4 hover:text-fg" onClick={() => setPinOpen(true)}>
              Hinweis anpinnen
            </button>
          </div>
        )
      ) : null}
      <div className="border-t border-line p-3">
        {emojiOpen ? (
          <div className="mb-2 flex flex-wrap gap-1 rounded-lg border border-line bg-bg-raised p-2" role="group" aria-label="Emoji in Nachricht einfügen">
            {EMOJI_CHOICES.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="flex size-10 items-center justify-center rounded-md text-xl hover:bg-bg focus-visible:bg-bg"
                aria-label={`${emoji} einfügen`}
                onClick={() => insertEmoji(emoji)}
              >
                {emoji}
              </button>
            ))}
          </div>
        ) : null}
        <form className="flex items-end gap-2" onSubmit={(event) => void send(event)}>
          <button
            type="button"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:bg-bg-raised hover:text-fg"
            aria-label="Emoji auswählen"
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((open) => !open)}
          >
            <Smile size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <textarea
            ref={composer}
            className="field min-h-10 max-h-28 min-w-0 flex-1 resize-none py-2"
            rows={1}
            maxLength={800}
            style={{ overflowY: "hidden" }}
            aria-label="Nachricht"
            placeholder="Nachricht schreiben"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && emojiOpen) {
                setEmojiOpen(false);
                return;
              }
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button className="btn-brand staff-chat-send flex h-10 shrink-0 items-center gap-2 px-3" type="submit" disabled={sending || !text.trim()}>
            <Send size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Senden</span>
          </button>
        </form>
      </div>
      <AlertDialog.Root
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleteTarget(null);
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[90] bg-black/70" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[91] w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-bg-raised p-5">
            <AlertDialog.Title className="text-base font-semibold text-fg">Nachricht für alle löschen?</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-sm text-muted">
              Die Nachricht wird aus dem {activeRoomLabel(path)} entfernt und ist danach für niemanden mehr sichtbar.
            </AlertDialog.Description>
            {deleteError ? <p className="mt-3 text-sm text-ember" role="status">{deleteError}</p> : null}
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <button type="button" className="btn-ghost" disabled={deletePending}>Abbrechen</button>
              </AlertDialog.Cancel>
              <button
                type="button"
                className="btn-brand"
                disabled={deletePending}
                onClick={() => {
                  if (!deleteTarget || deletePending) return;
                  setDeletePending(true);
                  void removeMessage(deleteTarget);
                }}
              >
                {deletePending ? "Wird gelöscht…" : "Für alle löschen"}
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}

function activeRoomLabel(path: string) {
  return roomOf(path) === "builder" ? "Builder-Chat" : "Teamchat";
}

function firebaseMessages(value: Record<string, Wire> | null): Wire[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value).flatMap(([id, message]) => {
    if (
      !message ||
      typeof message !== "object" ||
      typeof message.by !== "string" ||
      typeof message.text !== "string"
    ) {
      return [];
    }
    return [{
      id,
      by: message.by,
      text: message.text,
      ...(typeof message.ts === "number" && Number.isFinite(message.ts) ? { ts: message.ts } : {}),
    }];
  });
}

async function pushBuilderMessage(by: string, text: string): Promise<Wire> {
  const ts = Date.now();
  const result = await fbPush("chats/builder", { by, text, ts });
  if (!result?.name) throw new Error("Die Builder-Nachricht wurde nicht gespeichert.");
  return { id: result.name, by, text, ts };
}

function dayKey(ts?: number) {
  if (!ts) return "";
  const date = new Date(ts);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(ts?: number) {
  if (!ts) return "";
  const date = new Date(ts);
  const start = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(date)) / 86400000);
  if (diff === 0) return "Heute";
  if (diff === 1) return "Gestern";
  return date.toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "short" });
}

function clock(ts?: number) {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
}

function chatError(error: unknown) {
  if (error instanceof SecurityDenied) return "Keine Berechtigung für diesen Chat.";
  if (error instanceof SecurityDown) return "Chatserver nicht erreichbar.";
  if (error instanceof Error && error.message.startsWith("Firebase blockt ")) {
    return "Firebase hat den Zugriff auf diesen Chat abgelehnt. Bitte Staff-Zugang und Datenbankregeln prüfen.";
  }
  return "Chat-Anfrage fehlgeschlagen.";
}