import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageHero, Shell } from "@/components/site/shell";
import { SiteMascot } from "@/components/site/assistant";
import { CopyIp } from "@/components/site/live";
import { TEAM_BLOCKED } from "@/lib/alpen/content";

export const Route = createFileRoute("/prefix")({
  head: () => ({
    meta: [
      { title: "Team erstellen · AlpenSMP" },
      { name: "description", content: "Erstelle dein Team, wähle einen farbigen Prefix und kopiere die Befehle direkt für Minecraft." },
    ],
  }),
  component: PrefixPage,
});

const COLORS: { code: string; hex: string; ink: string; name: string }[] = [
  { code: "4", hex: "#AA0000", ink: "#fff", name: "Dunkelrot" },
  { code: "c", hex: "#FF5555", ink: "#1a0508", name: "Rot" },
  { code: "6", hex: "#FFAA00", ink: "#1a0508", name: "Orange" },
  { code: "e", hex: "#FFFF55", ink: "#1a0508", name: "Gelb" },
  { code: "2", hex: "#00AA00", ink: "#fff", name: "Dunkelgrün" },
  { code: "a", hex: "#55FF55", ink: "#1a0508", name: "Grün" },
  { code: "b", hex: "#55FFFF", ink: "#1a0508", name: "Hellblau" },
  { code: "3", hex: "#00AAAA", ink: "#fff", name: "Türkis" },
  { code: "1", hex: "#0000AA", ink: "#fff", name: "Dunkelblau" },
  { code: "9", hex: "#5555FF", ink: "#fff", name: "Blau" },
  { code: "d", hex: "#FF55FF", ink: "#1a0508", name: "Pink" },
  { code: "5", hex: "#AA00AA", ink: "#fff", name: "Lila" },
  { code: "7", hex: "#AAAAAA", ink: "#1a0508", name: "Grau" },
  { code: "8", hex: "#555555", ink: "#fff", name: "Dunkelgrau" },
  { code: "0", hex: "#000000", ink: "#fff", name: "Schwarz" },
  { code: "f", hex: "#FFFFFF", ink: "#1a0508", name: "Weiss" },
];

function PrefixPage() {
  const [code, setCode] = useState("c");
  const [name, setName] = useState("Alpen");
  const [teamName, setTeamName] = useState("Alpen");
  const color = COLORS.find((item) => item.code === code) ?? COLORS[1];
  const clean = name.replace(/[^a-zA-Z]/g, "").slice(0, 8);
  const cleanTeamName = teamName.replace(/[^a-zA-Z]/g, "").slice(0, 10);
  const token = `&${code}${clean}`;
  const command = `/team prefix ${token}`;
  const blocked = TEAM_BLOCKED.some((tag) => tag.toLowerCase() === cleanTeamName.toLowerCase());
  const prefixOk = clean.length > 0 && token.length >= 3 && token.length <= 10;
  const createOk = cleanTeamName.length >= 3 && cleanTeamName.length <= 10 && !blocked;
  const left = COLORS.filter((_, index) => index < 8);
  const right = COLORS.filter((_, index) => index >= 8);

  return (
    <Shell>
      <PageHero
        kicker="Ingame"
        title="Team erstellen & Prefix färben"
        lede="Wähle Namen und Farbe. Die fertigen Befehle kannst du direkt kopieren und in Minecraft einfügen."
      />
      <div className="shell py-12">
        <p className="mb-6 rounded-xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm text-fg">
          <strong>So geht’s:</strong> Befehl kopieren → Minecraft-Chat öffnen → einfügen → Enter.
          {" "}<span className="text-muted">Am PC: Chat mit T öffnen und mit Strg+V einfügen.</span>
        </p>
        <section className="card card-still p-5">
          <p className="kicker">Schritt 1</p>
          <h2 className="mt-2 text-lg font-semibold">Team erstellen</h2>
          <p className="mt-2 text-sm text-muted">
            3–10 Buchstaben, keine Leerzeichen. Reserviert: {TEAM_BLOCKED.join(", ")}.
          </p>
          <label className="mt-4 block text-sm font-medium" htmlFor="team-name">Teamname</label>
          <input
            id="team-name"
            className="field mt-2"
            maxLength={10}
            placeholder="Zum Beispiel Alpen"
            value={teamName}
            onChange={(event) => setTeamName(event.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 10))}
          />
          <p className={`mt-2 text-sm ${!createOk ? "text-brand" : "text-muted"}`}>
            {cleanTeamName.length}/10 Buchstaben
            {cleanTeamName.length < 3 ? " · mindestens 3 Buchstaben" : ""}
            {blocked ? " · dieser Teamname ist gesperrt" : ""}
          </p>
          {createOk ? (
            <div className="mt-3">
              <CopyIp value={`/team create ${cleanTeamName}`} label="Team-Befehl kopieren" />
            </div>
          ) : null}
        </section>
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_0.9fr]">
        <section className="card card-still p-5">
          <p className="kicker">Schritt 2 · Farbe</p>
          <h2 className="mt-2 text-lg font-semibold">Farbe auswählen</h2>
          <p className="mt-1 text-sm text-muted">Tippe eine Farbe an – der Code wird automatisch eingesetzt.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[left, right].map((column) => (
              <div key={column[0].code} className="space-y-2">
                {column.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    className="w-full rounded-full border-2 px-4 py-3 text-center text-sm font-bold"
                    aria-pressed={item.code === code}
                    style={{
                      background: item.hex,
                      color: item.ink,
                      borderColor: item.code === code ? "#fff" : "#111",
                    }}
                    onClick={() => setCode(item.code)}
                  >
                    &{item.code}
                    <span className="ml-2 font-medium opacity-80">{item.name}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </section>
        <section className="space-y-4">
          <article className="card card-still p-5">
            <p className="kicker">Schritt 2 · Kürzel</p>
            <h2 className="mt-2 text-lg font-semibold">Team-Prefix eingeben</h2>
            <p className="mt-1 text-sm text-muted">Das Kürzel erscheint hinter deinem Namen in der Spielerliste (Tab).</p>
            <label className="mt-3 block text-sm font-medium" htmlFor="team-prefix">Kürzel</label>
            <input
              id="team-prefix"
              className="field mt-3"
              maxLength={8}
              placeholder="Zum Beispiel Alpen"
              value={name}
              onChange={(event) => setName(event.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 8))}
            />
            <p className={`mt-2 text-sm ${!prefixOk ? "text-brand" : "text-muted"}`}>
              <code>{token || `&${code}`}</code> · {token.length}/10 Zeichen
              {clean.length === 0 ? " · mindestens ein Buchstabe" : ""}
            </p>
          </article>
          <article className="card card-still p-5">
            <p className="kicker">Schritt 3 · Im Spiel setzen</p>
            <h2 className="mt-2 text-lg font-semibold">Vorschau & Befehl</h2>
            <div className="mc-tab" aria-label="Vorschau der Tab-Liste">
              <p className="dim">Steve</p>
              <p>
                <span className="player">Spieler</span>
                <span style={{ color: color.hex }}> {clean || "Team"}</span>
              </p>
              <p className="dim">Alex</p>
            </div>
            <p className="mt-4 text-sm text-muted">Erstelle zuerst dein Team. Danach den Prefix-Befehl kopieren und im Minecraft-Chat ausführen.</p>
            <div className="mt-3">
              {prefixOk ? <CopyIp value={command} label="Prefix-Befehl kopieren" /> : <p className="text-sm text-brand">Gib mindestens einen Buchstaben ein.</p>}
            </div>
            <p className="mt-3 text-xs text-muted">Der Spielername bleibt weiss; nur das Team-Kürzel wird gefärbt.</p>
          </article>
        </section>
        </div>
      </div>
      <SiteMascot home="prefix" bias="look" line="Wähle erst deinen Teamnamen. Danach gestalten wir den Prefix zusammen." />
    </Shell>
  );
}
