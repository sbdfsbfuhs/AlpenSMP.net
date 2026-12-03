import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Compass,
  Headphones,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { PlayerCommands } from "@/components/site/commands";
import { SiteMascot } from "@/components/site/assistant";
import { ModsGuide } from "@/components/site/guide/mods";
import { BeginnerGuide } from "@/components/site/guide/beginner";
import { PageHero, Shell } from "@/components/site/shell";
import { GUIDE, type GuideChapter } from "@/lib/alpen/content";
import { entries, fbGet } from "@/lib/alpen/staff";

export const Route = createFileRoute("/guide")({
  head: () => ({
    meta: [
      { title: "Spieler-Guide · AlpenSMP" },
      {
        name: "description",
        content: "AlpenSMP, Minecraft-Grundlagen, Mods, Voice Chat und Spielerbefehle – direkt erreichbar.",
      },
    ],
  }),
  component: GuidePage,
});

type Section = "alpen" | "basics" | "mods" | "commands";

const CHAPTER_PRESENTATION: Record<string, { label: string; icon: LucideIcon }> = {
  "alpen-willkommen": { label: "Der Server", icon: Sparkles },
  "alpen-join": { label: "Schnell verbinden", icon: Server },
  "alpen-regeln": { label: "Fair zusammen spielen", icon: ShieldCheck },
  "alpen-voice": { label: "Optionaler Voice Chat", icon: Headphones },
  "alpen-teams": { label: "Gemeinsam unterwegs", icon: UsersRound },
};

function GuidePage() {
  const [section, setSection] = useState<Section>("alpen");
  const [query, setQuery] = useState("");
  const [topics, setTopics] = useState<{ title?: string; description?: string; category?: string; steps?: string; image?: string }[]>([]);
  const pickSection = (next: Section) => {
    setSection(next);
    if (window.location.hash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  };

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash === "mods") {
      setSection("mods");
      return;
    }
    if (hash === "befehle" || hash === "alpen-commands" || hash.startsWith("commands-")) {
      setSection("commands");
      return;
    }
    if (hash === "grundlagen") {
      setSection("basics");
      return;
    }
    const chapter = GUIDE.find((item) => item.id === hash);
    if (chapter) {
      setSection(chapter.id === "alpen-commands" ? "commands" : chapter.track === "mc" ? "basics" : "alpen");
    }
  }, []);

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (section === "mods" && id === "mods") {
      window.requestAnimationFrame(() => document.getElementById("mods")?.scrollIntoView({ block: "start" }));
      return;
    }
    if (section === "commands" && (id === "befehle" || id === "alpen-commands" || id.startsWith("commands-"))) {
      window.requestAnimationFrame(() => document.getElementById("befehle")?.scrollIntoView({ block: "start" }));
      return;
    }
    if (section === "basics" && (id === "grundlagen" || GUIDE.some((chapter) => chapter.id === id && chapter.track === "mc"))) {
      window.requestAnimationFrame(() => document.getElementById("grundlagen")?.scrollIntoView({ block: "start" }));
      return;
    }
    if (section !== "alpen" || !GUIDE.some((chapter) => chapter.id === id && chapter.track === "alpen")) return;
    window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  }, [section]);

  useEffect(() => {
    fbGet<Record<string, { title?: string; description?: string; category?: string; steps?: string; image?: string }>>("guideTopics")
      .then((value) => setTopics(entries(value).map(([, item]) => item)))
      .catch(() => setTopics([]));
  }, []);

  const chapters = useMemo(() => {
    const pool = section === "alpen"
      ? GUIDE.filter((chapter) => chapter.track === "alpen" && chapter.id !== "alpen-commands")
      : [];
    const q = query.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter((chapter) =>
      (chapter.title + chapter.description + chapter.keywords + chapter.blocks.join(" ")).toLowerCase().includes(q),
    );
  }, [section, query]);

  return (
    <Shell>
      <PageHero
        kicker="Spieler-Guide"
        title="Finde schnell deinen Einstieg."
        lede="Wähle direkt einen Bereich. Du musst dich nicht erst durch mehrere Auswahlseiten klicken."
      />
      <div id="start" className="shell scroll-mt-24 py-12">
        <GuideTabs section={section} onPick={pickSection} />
        {section === "alpen" ? (
          <>
            <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="kicker">AlpenSMP · Schnellstart</p>
                <h2 className="display mt-2 text-3xl">In wenigen Schritten startklar</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Adresse, Version und die wichtigsten Infos – kurz erklärt, damit du schnell ins Spiel kommst.
                </p>
              </div>
              <span className="chip-note shrink-0">Java &amp; Bedrock</span>
            </div>
            {topics.length ? (
              <div className="mb-8 grid gap-3 md:grid-cols-2">
                {topics.map((topic) => (
                  <article key={topic.title} className="card card-still p-5">
                    <p className="text-xs text-faint">{topic.category}</p>
                    <h2 className="text-xl font-semibold">{topic.title}</h2>
                    <p className="mt-2 text-sm text-muted">{topic.description}</p>
                    {topic.steps ? <p className="mt-2 text-sm whitespace-pre-line text-muted">{topic.steps}</p> : null}
                    {topic.image ? <img src={topic.image} alt={topic.title} className="mt-3 max-h-48 rounded-md object-cover" loading="lazy" decoding="async" /> : null}
                  </article>
                ))}
              </div>
            ) : null}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <label className="grid w-full max-w-xl gap-2 text-sm font-semibold">
                <span>Guide durchsuchen</span>
                <span className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
                  <input
                    id="guide-search"
                    className="field pl-10"
                    type="search"
                    placeholder="Zum Beispiel: Server-IP, Regeln oder Teams"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </span>
              </label>
              <p aria-live="polite" className="text-sm text-faint">
                {chapters.length} {chapters.length === 1 ? "Thema" : "Themen"}
              </p>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {chapters.map((chapter, index) => (
                <Chapter key={chapter.id} chapter={chapter} index={index + 1} total={chapters.length} />
              ))}
              {!chapters.length ? (
                <div className="card card-still col-span-full p-7 text-center sm:p-9">
                  <Search className="mx-auto size-6 text-brand" aria-hidden="true" />
                  <h3 className="mt-3 text-lg font-semibold">Kein passendes Thema gefunden</h3>
                  <p className="mt-1 text-sm text-muted">Versuch einen anderen Suchbegriff oder setz die Suche zurück.</p>
                  <button type="button" className="btn-ghost mx-auto mt-4" onClick={() => setQuery("")}>
                    Suche zurücksetzen
                  </button>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
        {section === "basics" ? (
          <div id="grundlagen" className="scroll-mt-24">
            <BeginnerGuide />
          </div>
        ) : null}
        {section === "mods" ? (
          <div id="mods" className="scroll-mt-24">
            <ModsGuide />
          </div>
        ) : null}
        {section === "commands" ? (
          <div id="befehle" className="mt-8 scroll-mt-24 border-t border-line pt-10">
            <PlayerCommands />
          </div>
        ) : null}
        {section === "alpen" || section === "commands" ? (
          <SiteMascot home="guide" bias="look" inset line="Such einen Befehl oder frag mich direkt." />
        ) : null}
      </div>
    </Shell>
  );
}

function GuideTabs({ section, onPick }: { section: Section; onPick: (section: Section) => void }) {
  const tabs: { id: Section; label: string }[] = [
    { id: "alpen", label: "AlpenSMP starten" },
    { id: "basics", label: "Minecraft lernen" },
    { id: "mods", label: "Mods & Voice" },
    { id: "commands", label: "Spieler-Befehle" },
  ];
  return (
    <nav className="guide-tabs mb-8" aria-label="Guide">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={section === tab.id ? "btn-brand" : "btn-ghost"}
          aria-current={section === tab.id ? "page" : undefined}
          onClick={() => onPick(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

function Chapter({ chapter, index, total }: { chapter: GuideChapter; index: number; total: number }) {
  const presentation = CHAPTER_PRESENTATION[chapter.id] ?? { label: "Guide", icon: Compass };
  const Icon = presentation.icon;
  return (
    <article
      id={chapter.id}
      aria-labelledby={`${chapter.id}-title`}
      className="card group flex scroll-mt-24 flex-col overflow-hidden p-0"
      style={{ transitionDelay: `${Math.min(index - 1, 4) * 80}ms` }}
    >
      <header className="flex items-start gap-4 border-b border-line p-5 sm:p-6">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand">
          <Icon className="size-5 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <p className="kicker">{presentation.label}</p>
            <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs tabular-nums text-faint">
              {String(index).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
          </div>
          <h2 id={`${chapter.id}-title`} className="mt-2 text-xl font-semibold sm:text-2xl">
            {chapter.title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{chapter.description}</p>
        </div>
      </header>
      <ul className="grid flex-1 content-start gap-2.5 p-5 sm:p-6">
        {chapter.blocks.map((block) => (
          <li key={block} className="flex items-start gap-3 rounded-lg border border-line/70 bg-bg/40 p-3.5 text-sm leading-relaxed text-muted">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand/15 text-brand">
              <Check className="size-3.5" aria-hidden="true" />
            </span>
            <span>{block}</span>
          </li>
        ))}
      </ul>
      {chapter.id === "alpen-regeln" ? (
        <footer className="border-t border-line p-5 sm:px-6">
          <Link to="/regeln" className="btn-ghost inline-flex items-center gap-2">
            Verbindliches Regelwerk lesen
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </footer>
      ) : null}
    </article>
  );
}
