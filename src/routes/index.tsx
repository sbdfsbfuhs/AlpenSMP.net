import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Compass,
  Map,
  Mic,
  Pause,
  Play,
  Shield,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { DiscordLink, Shell, TikTokLink } from "@/components/site/shell";
import { ModrinthLink } from "@/components/site/guide/mods";
import { SiteMascot } from "@/components/site/assistant";
import { HomeLiveCard } from "@/components/site/broadcast";
import { CopyIp, MotdNotice, PlayerChart, PlayerLeaderboards, StatStrip, StatusCard } from "@/components/site/live";
import { SeasonalDecorations, YearRecapFireworks } from "@/components/site/season-decor";
import { HomeTeamShowcase } from "@/components/site/home-team";
import { FEATURES, PILLARS } from "@/lib/alpen/content";
import { newYearBadgeLabel } from "@/lib/alpen/seasons";
import { SITE } from "@/lib/alpen/site";

export const Route = createFileRoute("/")({
  component: Home,
});

type Sky = "morning" | "day" | "evening" | "night";

function skyOf(date = new Date()): Sky {
  const hour = date.getHours();
  if (hour >= 5 && hour < 10) return "morning";
  if (hour >= 10 && hour < 16) return "day";
  if (hour >= 16 && hour < 21) return "evening";
  return "night";
}

function useSky() {
  const [sky, setSky] = useState<Sky | "">("");
  useEffect(() => {
    const tick = () => setSky(skyOf());
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, []);
  return sky;
}

function SeasonBadge({ labelOverride }: { labelOverride?: string }) {
  const [label, setLabel] = useState("");
  const [season, setSeason] = useState("");
  const [eggFound, setEggFound] = useState(false);
  useEffect(() => {
    const read = () => {
      const root = document.documentElement;
      const nextSeason = root.dataset.season || "";
      setLabel(root.dataset.seasonLabel || "");
      setSeason(nextSeason);
      if (nextSeason !== "easter") setEggFound(false);
    };
    read();
    window.addEventListener("alpen-season", read);
    return () => window.removeEventListener("alpen-season", read);
  }, []);
  const displayLabel =
    season === "newyear"
      ? newYearBadgeLabel()
      : labelOverride
        ? label
          ? `${label} · ${labelOverride}`
          : labelOverride
        : label;
  if (!displayLabel) return null;
  return (
    <div className={`season-badge-wrap${labelOverride ? " year-recap-season-wrap" : ""}`}>
      <div className={`season-badge${labelOverride ? " year-recap-season" : ""}`}>
        {season === "newyear" ? (
          <Sparkles className="season-badge-newyear-icon" aria-hidden="true" />
        ) : null}
        <span>{displayLabel}</span>
        {season === "easter" && !labelOverride ? (
          <button
            type="button"
            className="season-egg-secret"
            aria-label={
              eggFound ? "Goldenes Osterei gefunden" : "Verstecktes goldenes Osterei entdecken"
            }
            aria-pressed={eggFound}
            onClick={() => setEggFound(true)}
          >
            <svg viewBox="0 0 20 24" aria-hidden="true">
              <ellipse cx="10" cy="13" rx="7" ry="9" />
              <path d="M4 12h12M6 17h8" />
            </svg>
          </button>
        ) : null}
      </div>
      {eggFound ? (
        <span className="season-egg-found" role="status">
          Das goldene Alpen-Ei ist gefunden — frohe Ostern!
        </span>
      ) : null}
    </div>
  );
}

const YEAR_MEMORIES = [
  {
    src: "/media/year-recap/castle-moonlight.jpg",
    alt: "Spieler treffen sich an einer Burg bei Nacht.",
  },
  {
    src: "/media/year-recap/castle-celebration.jpg",
    alt: "Beleuchtete Burg unter dem Mond.",
  },
  {
    src: "/media/year-recap/castle-day.jpg",
    alt: "Holzhaus auf einem Hügel zwischen Kirschbäumen.",
  },
  {
    src: "/media/year-recap/cherry-gathering.jpg",
    alt: "Zwei Spieler unter einem Tor aus Kirschblüten.",
  },
  {
    src: "/media/year-recap/floating-garden.jpg",
    alt: "Schwebende Insel mit Kirschbäumen bei Nacht.",
  },
  {
    src: "/media/year-recap/misty-bridge.jpg",
    alt: "Steinbrücke im Nebel.",
  },
  {
    src: "/media/builds/build-1.jpg",
    alt: "Nächtlicher Weg durch die Minecraft-Welt.",
  },
  {
    src: "/media/builds/build-2.jpg",
    alt: "Turm und Statue bei Sonnenuntergang.",
  },
  {
    src: "/media/builds/build-3.jpg",
    alt: "Leuchtender Beacon-Turm auf einer Insel.",
  },
  {
    src: "/media/builds/build-4.jpg",
    alt: "Spieler mit Werkbank im Abendlicht.",
  },
  {
    src: "/media/year-recap/recap-11.webp",
    alt: "Zwei Spieler treffen sich in einem steinernen Raum.",
  },
  {
    src: "/media/year-recap/recap-12.webp",
    alt: "Spieler versammeln sich bei einem Treffen im Wald.",
  },
  {
    src: "/media/year-recap/recap-13.webp",
    alt: "Minecraft-Spieler in einer grünen Landschaft.",
  },
  {
    src: "/media/year-recap/recap-14.webp",
    alt: "Ein heller Aufbau in einer tiefen Höhle.",
  },
  {
    src: "/media/year-recap/recap-15.webp",
    alt: "Spieler an einer beleuchteten Handelsstation.",
  },
  {
    src: "/media/year-recap/recap-16.webp",
    alt: "Nebel liegt über einer steinernen Brücke.",
  },
  {
    src: "/media/year-recap/recap-17.webp",
    alt: "Kirschblüten-Insel mit einem kleinen Garten bei Nacht.",
  },
  {
    src: "/media/year-recap/recap-18.webp",
    alt: "Holzhaus zwischen Kirschbäumen auf einem Hügel.",
  },
  {
    src: "/media/year-recap/recap-19.webp",
    alt: "Hohe gotische Burg unter einem hellen Himmel.",
  },
  {
    src: "/media/year-recap/recap-20.webp",
    alt: "Drei Spieler stehen vor einem Holzhaus.",
  },
  {
    src: "/media/year-recap/recap-21.webp",
    alt: "Ein Spieler unter Kirschblüten in einer ruhigen Ecke.",
  },
  {
    src: "/media/year-recap/recap-22.webp",
    alt: "Große Festung mit mehreren Türmen in der Nacht.",
  },
  {
    src: "/media/year-recap/recap-23.webp",
    alt: "Spieler in einem unterirdischen Gang aus Stein und Kupfer.",
  },
  {
    src: "/media/year-recap/recap-24.webp",
    alt: "Weißer Tempel auf hohen Säulen.",
  },
  {
    src: "/media/year-recap/recap-25.webp",
    alt: "Zwei Spieler auf einer Bühne aus Kirschblüten.",
  },
  {
    src: "/media/year-recap/recap-26.webp",
    alt: "Gedenkkreuz mit Blumen an einem grünen Hang.",
  },
  {
    src: "/media/year-recap/recap-27.webp",
    alt: "Spieler treffen sich in einem Haus aus Holz und Kupfer.",
  },
  {
    src: "/media/year-recap/recap-28.webp",
    alt: "Spieler in einem Tempel aus Prismarin.",
  },
  {
    src: "/media/year-recap/recap-29.webp",
    alt: "Ein Spieler mit rotem Helm über den Wolken.",
  },
  {
    src: "/media/year-recap/recap-30.webp",
    alt: "Schildkröten schwimmen durch ein Wasserbecken.",
  },
  {
    src: "/media/year-recap/recap-31.webp",
    alt: "Spieler auf einem hölzernen Dach bei Sonnenaufgang.",
  },
  {
    src: "/media/year-recap/recap-32.webp",
    alt: "Spieler auf einem hölzernen Dach unter dem Nachthimmel.",
  },
  {
    src: "/media/year-recap/recap-33.webp",
    alt: "Spieler arbeiten gemeinsam an einer Redstone-Farm.",
  },
];

const HERO_MEMORIES_PER_GROUP = 6;
const HERO_GROUP_INTERVAL_MS = 15_000;
type YearMemory = (typeof YEAR_MEMORIES)[number];

function MemoryPhotoButton({
  memory,
  className,
  loading,
  style,
  onSelect,
}: {
  memory: YearMemory;
  className: string;
  loading: "eager" | "lazy";
  style?: CSSProperties;
  onSelect: (memory: YearMemory) => void;
}) {
  return (
    <button
      type="button"
      className={className}
      aria-label={`Foto vergrößern: ${memory.alt}`}
      style={style}
      onClick={() => onSelect(memory)}
    >
      <span className="memory-card-frame">
        <img src={memory.src} alt="" decoding="async" loading={loading} />
      </span>
      <span className="memory-pin" aria-hidden="true" />
    </button>
  );
}

function YearMemoryWall({
  isPaused,
  isPreviewOpen,
  onPauseChange,
  onSelect,
}: {
  isPaused: boolean;
  isPreviewOpen: boolean;
  onPauseChange: (isPaused: boolean) => void;
  onSelect: (memory: YearMemory) => void;
}) {
  const [activeGroup, setActiveGroup] = useState(0);
  const groupCount = Math.ceil(YEAR_MEMORIES.length / HERO_MEMORIES_PER_GROUP);

  useEffect(() => {
    if (
      isPaused ||
      isPreviewOpen ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setActiveGroup((currentGroup) => (currentGroup + 1) % groupCount);
    }, HERO_GROUP_INTERVAL_MS);

    return () => window.clearTimeout(timer);
  }, [activeGroup, groupCount, isPaused, isPreviewOpen]);

  const activeMemories = YEAR_MEMORIES.slice(
    activeGroup * HERO_MEMORIES_PER_GROUP,
    (activeGroup + 1) * HERO_MEMORIES_PER_GROUP,
  );

  return (
    <>
      <div className={`year-wall${isPaused || isPreviewOpen ? " is-paused" : ""}`}>
        <div className="year-wall-board">
          {activeMemories.map((memory, index) => (
            <MemoryPhotoButton
              key={`${activeGroup}-${memory.src}`}
              memory={memory}
              className={`memory-card memory-card-${index}`}
              loading="eager"
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
      <button
        type="button"
        className="year-wall-toggle"
        aria-label={isPaused ? "Pinnwand-Fotos fortsetzen" : "Pinnwand-Fotos pausieren"}
        aria-pressed={isPaused}
        onClick={() => onPauseChange(!isPaused)}
      >
        {isPaused ? (
          <Play className="size-4" aria-hidden="true" />
        ) : (
          <Pause className="size-4" aria-hidden="true" />
        )}
      </button>
    </>
  );
}

function MemoryPreviewDialog({
  activeMemory,
  onClose,
}: {
  activeMemory: YearMemory | null;
  onClose: () => void;
}) {
  const previewRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = previewRef.current;
    if (!dialog) return;
    if (activeMemory && !dialog.open) dialog.showModal();
    else if (!activeMemory && dialog.open) dialog.close();
  }, [activeMemory]);

  return (
    <dialog
      ref={previewRef}
      className="memory-preview"
      aria-label={activeMemory ? `Jahresrückblick: ${activeMemory.alt}` : "Jahresrückblick-Foto"}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      {activeMemory ? (
        <>
          <button
            type="button"
            className="memory-preview-close"
            aria-label="Foto schließen"
            onClick={() => previewRef.current?.close()}
          >
            <X className="size-5" aria-hidden="true" />
          </button>
          <img src={activeMemory.src} alt={activeMemory.alt} />
        </>
      ) : null}
    </dialog>
  );
}

function YearRecapSection({ onSelect }: { onSelect: (memory: YearMemory) => void }) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [hasEntered, setHasEntered] = useState(false);
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  const visibleMemories = showAllPhotos ? YEAR_MEMORIES : YEAR_MEMORIES.slice(0, 10);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      setHasEntered(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="year-recap"
      className={`year-recap-section${hasEntered ? " is-entered" : ""}`}
    >
      <YearRecapFireworks />
      <div className="shell">
        <div className="year-recap-intro">
          <p className="kicker">Rückblick 2026</p>
          <h2 className="display mt-3 text-4xl md:text-6xl">
            Danke, danke, danke für all die tollen Momente.
          </h2>
          <p className="mt-4 max-w-2xl text-muted">
            Danke, dass ihr AlpenSMP mit euren Builds, Ideen und gemeinsamen Abenteuern gefüllt habt.
            Hier sammeln wir Erinnerungen an ein großartiges Jahr mit euch.
          </p>
        </div>
        <div
          id="year-recap-board"
          className="year-recap-board"
          role="group"
          aria-label="Erinnerungsfotos aus dem Jahr 2026"
        >
          {visibleMemories.map((memory, index) => (
            <MemoryPhotoButton
              key={memory.src}
              memory={memory}
              className={`year-recap-photo year-recap-photo-${index}`}
              loading="lazy"
              style={{
                animationDelay: `${120 + Math.min(index, 8) * 70}ms`,
              }}
              onSelect={onSelect}
            />
          ))}
        </div>
        <div className="year-recap-actions">
          <button
            type="button"
            className="btn-ghost year-recap-expand"
            aria-controls="year-recap-board"
            aria-expanded={showAllPhotos}
            onClick={() => setShowAllPhotos((shown) => !shown)}
          >
            {showAllPhotos
              ? "Weniger Fotos anzeigen"
              : `Alle ${YEAR_MEMORIES.length} Fotos ansehen`}
            <ChevronDown className="year-recap-expand-icon size-4" aria-hidden="true" />
          </button>
          <a
            className="btn-brand year-recap-submit"
            href="/community#community-review-form"
          >
            Rezension in der Community hinterlassen{" "}
            <ArrowRight className="size-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

function Home() {
  const sky = useSky();
  const [isPaused, setIsPaused] = useState(false);
  const [activeMemory, setActiveMemory] = useState<YearMemory | null>(null);
  const rankingsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (window.location.hash === "#player-rankings" && rankingsRef.current) {
      rankingsRef.current.open = true;
    }
  }, []);

  return (
    <Shell>
      <section className="hero-sky home-hero home-year-recap relative overflow-hidden border-b border-line" data-sky={sky || undefined}>
        <YearMemoryWall
          isPaused={isPaused}
          isPreviewOpen={activeMemory !== null}
          onPauseChange={setIsPaused}
          onSelect={setActiveMemory}
        />
        <div className="hero-read" />
        <SeasonalDecorations />
        <div className="shell relative z-[3] hero-layout home-hero-layout">
          <div className="home-hero-copy">
            <p className="kicker">Deutschsprachiger Minecraft Survival Server</p>
            <SeasonBadge labelOverride="Rückblick 2026" />
            <h1 className="display mt-3 text-6xl text-fg md:text-8xl">
              Alpen<span className="text-brand">SMP</span>
            </h1>
            <p className="display mt-4 max-w-2xl text-2xl text-fg italic md:text-3xl">
              Vanilla Survival. Faire Community. Persönliche Serverleitung.
            </p>
            <p className="mt-4 max-w-xl text-base text-muted md:text-lg">Eine Welt für Java und Bedrock. Kostenlos und ohne Pay-to-Win.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/server" className="btn-brand">
                So spielst du mit <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <div className="home-hero-live">
            <HomeLiveCard />
            <MotdNotice />
            <StatusCard compact />
          </div>
        </div>
        <a className="home-scroll-cue" href="#year-recap" aria-label="Zum Jahresrückblick 2026">
          <span>Weiter entdecken</span>
          <ChevronDown className="size-4" aria-hidden="true" />
        </a>
      </section>

      <YearRecapSection onSelect={setActiveMemory} />
      <MemoryPreviewDialog activeMemory={activeMemory} onClose={() => setActiveMemory(null)} />

      <section id="home-about" className="shell scroll-mt-24 py-14 md:py-16">
        <div className="max-w-2xl">
          <p className="kicker">Über AlpenSMP</p>
          <h2 className="display mt-3 text-3xl md:text-4xl">Einfach Minecraft spielen – fair und gemeinsam.</h2>
          <p className="mt-4 text-muted">
            Eine gemeinsame Survival-Welt mit fairer, deutschsprachiger Community. Keine Pay-to-Win-Mechaniken, keine
            überladenen Plugins – nur Minecraft, so wie es gedacht ist.
          </p>
        </div>
        <div className="stagger mt-8 grid gap-4 md:grid-cols-3">
          {PILLARS.map((item) => (
            <article key={item.title} className="card p-5">
              <h3 className="text-lg font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm text-muted">{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <SiteMascot home="index" line="Frag mich nach der IP oder den Regeln." />

      <section className="border-y border-line bg-bg-raised py-14 md:py-16">
        <div className="shell">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="kicker">Auf dem Server</p>
              <h2 className="display mt-3 text-3xl md:text-4xl">Das Wichtigste auf einen Blick</h2>
            </div>
            <Link to="/features" className="btn-ghost">
              Alle Features ansehen <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="stagger mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.filter((feature) => ["survival", "claims", "voice", "graves"].includes(feature.id)).map((feature) => (
              <Link key={feature.id} to="/features" hash={feature.id} className="card p-4 hover:border-brand/50">
                <Sparkles className="size-4 text-brand" />
                <h3 className="mt-2 font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm text-muted">{feature.summary}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-ice">Mehr erfahren <ArrowRight className="size-3" /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="entdecken" className="shell scroll-mt-24 py-14 md:py-16">
        <div className="max-w-2xl">
          <p className="kicker">Auf der Website</p>
          <h2 className="display mt-3 text-3xl md:text-4xl">Was möchtest du finden?</h2>
          <p className="mt-3 text-muted">Die wichtigsten Infos und Werkzeuge – direkt an einem Ort.</p>
        </div>
        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/guide" className="card home-discovery-card p-5">
            <BookOpen className="size-5 text-brand" />
            <h3 className="mt-3 font-semibold">Guide & Befehle</h3>
            <p className="mt-2 text-sm text-muted">Einstieg, Claims, Teams und hilfreiche Befehle.</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ice">Zum Guide <ArrowRight className="size-4" /></span>
          </Link>
          <Link to="/regeln" className="card home-discovery-card p-5">
            <Shield className="size-5 text-brand" />
            <h3 className="mt-3 font-semibold">Regeln</h3>
            <p className="mt-2 text-sm text-muted">Alles für ein faires Miteinander auf dem Server.</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ice">Regeln lesen <ArrowRight className="size-4" /></span>
          </Link>
          <Link to="/community" className="card home-discovery-card p-5">
            <Users className="size-5 text-brand" />
            <h3 className="mt-3 font-semibold">Community & Events</h3>
            <p className="mt-2 text-sm text-muted">Discord, Neuigkeiten, Aktionen und gemeinsame Projekte.</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ice">Community entdecken <ArrowRight className="size-4" /></span>
          </Link>
          <Link to="/server" className="card home-discovery-card p-5">
            <Compass className="size-5 text-brand" />
            <h3 className="mt-3 font-semibold">Server & Beitritt</h3>
            <p className="mt-2 text-sm text-muted">Live-Status, Version sowie alle Schritte zum Mitspielen.</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ice">Server ansehen <ArrowRight className="size-4" /></span>
          </Link>
        </div>
      </section>

      <section className="border-y border-line bg-bg-raised py-12 md:py-14">
        <div className="shell">
          <div className="mb-6">
            <p className="kicker">Live vom Server</p>
            <h2 className="display mt-3 text-3xl md:text-4xl">AlpenSMP gerade jetzt</h2>
            <p className="mt-2 text-sm text-muted">Spielerzahlen und Community-Statistiken.</p>
          </div>
          <div className="space-y-4">
            <StatStrip />
            <PlayerChart />
            <details
              ref={rankingsRef}
              id="player-rankings"
              className="home-rankings-disclosure scroll-mt-24"
            >
              <summary>
                <span>
                  <strong>Spieler-Ranglisten</strong>
                  <small>Top-Spieler nach Spielzeit, Kills und Toden</small>
                </span>
              </summary>
              <div className="home-rankings-content">
                <PlayerLeaderboards />
              </div>
            </details>
          </div>
        </div>
      </section>

      <section id="join" className="shell scroll-mt-24 grid gap-4 py-14 md:py-16 lg:grid-cols-3">
        <article className="card overflow-hidden lg:col-span-2">
          <img src="/media/lichen.jpg" alt="Fichten und Flechten im Alpenwald" className="tone-red h-44 w-full object-cover" loading="lazy" decoding="async" />
          <div className="grid gap-6 p-6 md:grid-cols-2">
            <div>
              <div className="flex items-center gap-2 text-brand">
                <Shield className="size-4" />
                <h3 className="font-semibold text-fg">Java Edition</h3>
              </div>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
                <li>Minecraft Java öffnen</li>
                <li>Mehrspieler, Server hinzufügen</li>
                <li>Adresse eintragen, Port leer lassen</li>
                <li>Beitreten</li>
              </ol>
              <p className="mt-3 text-sm text-muted">
                Der SRV-Eintrag schickt den Client auf {SITE.play}, Port {SITE.javaPort}.
              </p>
              <div className="mt-4">
                <CopyIp value={SITE.ip} label="Java" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2 text-brand">
                <Map className="size-4" />
                <h3 className="font-semibold text-fg">Bedrock Edition</h3>
              </div>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
                <li>Minecraft Bedrock öffnen</li>
                <li>Server hinzufügen</li>
                <li>Adresse und Port eintragen</li>
                <li>Beitreten</li>
              </ol>
              <p className="mt-3 text-sm text-muted">Bedrock ignoriert den SRV-Eintrag.</p>
              <div className="mt-4 space-y-2">
                <CopyIp value={SITE.play} label="Bedrock" />
                <CopyIp value={SITE.bedrockPort} label="Port" />
              </div>
              <Link to="/server" hash="bedrock-guide" className="btn-ghost mt-3">
                Bedrock Schritt für Schritt <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </article>
        <article id="mods" className="card scroll-mt-24 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ice/10 text-ice">
              <Mic className="size-5" />
            </span>
            <div>
              <p className="kicker">Mehr entdecken</p>
              <h3 className="text-xl font-semibold text-fg">Voice, Karte & Community</h3>
            </div>
          </div>

          <section className="mt-5 border-t border-line pt-5" aria-labelledby="home-voice-title">
            <div className="flex items-center gap-2 text-brand">
              <Mic className="size-4" />
              <h4 id="home-voice-title" className="font-semibold text-fg">Voice Chat & Mods</h4>
              <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-muted">optional</span>
            </div>
            <p className="mt-2 text-sm text-muted">
              Simple Voice Chat ist optional und nur für Java. Bedrock-Spieler können ohne Mods mitspielen.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to="/guide" hash="mods" className="btn-ghost">
                Mods & Voice erklärt <ArrowRight className="size-4" />
              </Link>
              <ModrinthLink href={SITE.modrinthApp}>Modrinth App</ModrinthLink>
            </div>
          </section>

          <section className="mt-5 border-t border-line pt-5" aria-labelledby="home-map-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-brand">
                <Map className="size-4" />
                <h4 id="home-map-title" className="font-semibold text-fg">Live-Karte</h4>
              </div>
              <span className="rounded-full border border-brand/30 bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand">
                Jetzt verfügbar
              </span>
            </div>
            <p className="mt-2 text-sm text-muted">
              Erkunde die Hauptworld live in der eingebetteten BlueMap.
            </p>
            <Link to="/karte" className="btn-ghost mt-3">
              Live-Karte ansehen <ArrowRight className="size-4" />
            </Link>
          </section>

          <section className="mt-5 border-t border-line pt-5" aria-labelledby="home-community-title">
            <div className="flex items-center gap-2 text-brand">
              <Users className="size-4" />
              <h4 id="home-community-title" className="font-semibold text-fg">Community & Updates</h4>
            </div>
            <p className="mt-2 text-sm text-muted">
              Support und Neuigkeiten im Discord, Clips und Einblicke auf TikTok {SITE.tiktokHandle}.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <DiscordLink>Discord beitreten</DiscordLink>
              <TikTokLink />
            </div>
          </section>
        </article>
      </section>

      <HomeTeamShowcase />
    </Shell>
  );
}
