import { useEffect, useRef, useState, type FormEvent } from "react";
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

const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;

type Msg = { by?: string; text?: string; ts?: number };
type Wire = Msg & { id?: string };

export function StaffChat({ user, team = true, builder = false, dock = false }: { user: StaffSession; team?: boolean; builder?: boolean; dock?: boolean }) {
  const rooms = [
    ...(team ? [{ path: "chats/team", title: "Team" }] : []),
    ...(builder ? [{ path: "chats/builder", title: "Builder" }] : []),
  ];
  const [path, setPath] = useState(rooms[0]?.path || "chats/team");
  const active = rooms.find((room) => room.path === path) || rooms[0];
  if (!active) return null;
  return (
    <div className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-bg shadow-lg ${dock ? "h-full" : "h-[min(72vh,740px)]"}`}>
      <header className="flex items-center gap-2 border-b border-line px-3 py-2">
        {rooms.length > 1 ? (
          <div className="flex gap-1">
            {rooms.map((room) => (
              <button
                key={room.path}
                type="button"
                className={`rounded-full px-3 py-1 text-sm ${room.path === active.path ? "bg-brand text-white" : "border border-line"}`}
                onClick={() => setPath(room.path)}
              >
                {room.title}
              </button>
            ))}
          </div>
        ) : (
          <h2 className="font-semibold">{active.title}</h2>
        )}
      </header>
      <ChatThread path={active.path} user={user} />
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
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(0);
  const room = roomOf(path);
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
    .sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));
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
    }
  }

  async function removeMessage(id: string) {
    try {
      if (room === "builder") {
        await fbRemove(`chats/builder/${encodeURIComponent(id)}`);
      } else {
        await securityJson(`/api/chat/${room}/${encodeURIComponent(id)}`, { method: "DELETE" });
      }
      setRemote((current) => current.filter((item) => item.id !== id));
      setHint("Verbunden");
    } catch (err) {
      setHint(chatError(err));
    }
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
      {pinned?.text ? (
        <p className="border-b border-brand/40 bg-brand/10 px-3 py-2 text-sm">
          <span className="text-xs font-semibold text-brand">Angepinnt</span>
          <span className="mt-0.5 block whitespace-pre-wrap">{pinned.text}</span>
          {user.role === "owner" ? (
            <button
              type="button"
              className="mt-1 text-xs text-muted underline"
              onClick={() => void removePin()}
            >
              Lösen
            </button>
          ) : null}
        </p>
      ) : null}
      <div
        ref={box}
        className="relative min-h-0 flex-1 space-y-1 overflow-y-auto bg-[radial-gradient(circle_at_20%_10%,rgb(227_27_50/0.05),transparent_28%)] px-3 py-3"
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
          return (
            <div key={key}>
              {showDay ? (
                <p className="mx-auto my-3 w-fit rounded-full bg-bg-raised px-3 py-1 text-xs text-muted">{dayLabel(item.ts)}</p>
              ) : null}
              <div className={`flex ${mine ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-2"}`}>
                <div className={`flex max-w-[85%] items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                {!grouped ? (
                  <StaffProfileAvatar
                    username={author}
                    minecraftName={profile?.minecraftName}
                    avatarData={profile?.avatarData}
                    color={accent}
                    className="size-10 text-xs"
                  />
                ) : (
                  <span className="size-7 shrink-0" />
                )}
                <div
                  className={`min-w-0 rounded-2xl px-3 py-1.5 text-sm ${mine ? "rounded-br-md border text-white" : "rounded-bl-md border border-line bg-bg-raised"}`}
                  style={{
                    borderColor: `${accent}${mine ? "a0" : "80"}`,
                    ...(mine ? { backgroundColor: `${accent}30` } : {}),
                  }}
                >
                  {!mine && !grouped ? (
                    <p className="text-xs font-semibold" style={{ color: accent }}>
                      {profile?.displayName || author}
                    </p>
                  ) : null}
                  <p className="whitespace-pre-wrap break-words">{item.text}</p>
                  <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-muted"}`}>
                    {clock(item.ts)}
                    {user.role === "owner" && messageId ? (
                      <button type="button" className="ml-2 underline" onClick={() => void removeMessage(messageId)}>
                        Löschen
                      </button>
                    ) : null}
                  </p>
                </div>
              </div>
              </div>
            </div>
          );
        })}
        {!list.length ? <p className="py-8 text-center text-sm text-muted">Noch keine Nachrichten</p> : null}
      </div>
      {away > 0 ? (
        <button
          type="button"
          className="mx-auto -mt-8 mb-1 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white"
          onClick={() => {
            stick.current = true;
            if (box.current) box.current.scrollTop = box.current.scrollHeight;
            setAway(0);
          }}
        >
          {away} neu
        </button>
      ) : null}
      {path === "chats/team" && user.role === "owner" ? (
        pinOpen ? (
          <form className="flex gap-2 border-t border-line px-3 py-2" onSubmit={(event) => void savePin(event)}>
            <input className="field" placeholder="Oben anpinnen" value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button className="btn-ghost" type="submit">
              Anpinnen
            </button>
          </form>
        ) : (
          <div className="border-t border-line px-3 py-1">
            <button type="button" className="text-xs text-muted underline" onClick={() => setPinOpen(true)}>
              Nachricht anpinnen
            </button>
          </div>
        )
      ) : null}
      <form className="flex items-end gap-2 border-t border-line p-2" onSubmit={send}>
        <textarea
          className="field max-h-28 min-h-11 resize-none"
          rows={1}
          placeholder="Nachricht"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button className="btn-brand shrink-0" type="submit">
          Senden
        </button>
      </form>
    </>
  );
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