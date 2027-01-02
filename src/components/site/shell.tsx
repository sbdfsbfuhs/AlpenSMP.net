import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CautionTape, useSiteNotice } from "@/components/site/live";
import { LiveDock, ServerStatusBanner } from "@/components/site/broadcast";
import { LockScreen } from "@/components/site/offline-run";
import { MORE, NAV, SITE } from "@/lib/alpen/site";
import { FooterReview } from "@/components/site/reviews";
import { SiteSearch } from "@/components/site/site-search";
import { PlayerCommandsProvider } from "@/components/site/player-commands-provider";
import { GlobalNewYearFireworks } from "@/components/site/season-decor";

export function Shell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const notice = useSiteNotice();
  const typed = notice?.type || notice?.status_type;
  const customBanner = Boolean(notice?.is_active && typed && typed !== "online" && !notice.lockdown);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const el = event.target instanceof Element ? event.target.closest("button, a, summary") : null;
      if (!el) return;
      navigator.vibrate?.(15);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  useEffect(() => {
    if (path.startsWith("/team")) return;
    const root = document.getElementById("main");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>("section, article.card")).filter((node) => {
      if (node.classList.contains("hero-sky") || node.closest(".hero-sky")) return false;
      if (node.tagName === "SECTION" && node.parentElement?.closest("section")) return false;
      if (node.tagName === "ARTICLE" && node.parentElement?.closest("article")) return false;
      return true;
    });
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("risen");
          seen.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.08 },
    );
    for (const node of nodes) {
      node.classList.add("rise");
      seen.observe(node);
    }
    return () => seen.disconnect();
  }, [path]);
  useEffect(() => {
    if (path !== "/") return;
    const hero = document.querySelector<HTMLElement>(".home-year-recap");
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => {
      hero.classList.toggle("is-offscreen", !entry.isIntersecting);
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [path]);
  const locked = Boolean(
    notice?.is_active && notice.lockdown && !path.startsWith("/team") && path !== "/ki-transparenz",
  );
  if (locked && notice) {
    return <LockScreen notice={notice} />;
  }
  return (
    <PlayerCommandsProvider>
    <div className={`relative min-h-screen bg-bg text-fg${path.startsWith("/team") ? " shell-team" : ""}`}>
      <div className="aurora" aria-hidden="true" />
      <div className="embers" aria-hidden="true">
        <span /><span /><span /><span /><span /><span /><span /><span />
      </div>
      <div className="relative z-10">
        <GlobalNewYearFireworks />
      {customBanner ? null : <CautionTape notice={notice} />}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-brand focus:px-3 focus:py-2 focus:text-fg"
      >
        Zum Inhalt springen
      </a>
      <Header />
      <ServerStatusBanner />
      {path === "/" ? null : <LiveDock />}
      <main id="main" className={path.startsWith("/team") ? undefined : "page-enter"}>{children}</main>
      <Footer />
      </div>
    </div>
    </PlayerCommandsProvider>
  );
}

function Mark() {
  return <img src="/logo.png" alt="" aria-hidden="true" className="size-11 object-contain" />;
}

function Header() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const frame = path.startsWith("/team") ? "shell-staff" : "shell";
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const close = () => setOpen(false);
  const primary = NAV.filter((item) => ["/server", "/guide", "/features", "/community", "/changelog"].includes(item.to));
  const additional = [...NAV.filter((item) => !primary.some((main) => main.to === item.to)), ...MORE];
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-bg/90 backdrop-blur">
      <div className={`${frame} flex h-16 items-center gap-4`}>
        <Link to="/" className="brand flex items-center gap-3" onClick={close}>
          <Mark />
          <span className="display text-lg text-fg">
            Alpen<span className="text-brand">SMP</span>
          </span>
        </Link>
        <nav className="ml-auto hidden min-w-0 items-center gap-1 lg:flex" aria-label="Hauptnavigation">
          {primary.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className="nav-link rounded-md px-3 py-2 text-sm text-muted hover:text-fg data-[status=active]:text-fg"
            >
              {item.label}
            </Link>
          ))}
          <div className="site-more-menu">
            <button
              type="button"
              className="nav-link inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm text-muted hover:text-fg"
              aria-expanded={moreOpen}
              aria-controls="site-more-links"
              onClick={() => setMoreOpen((value) => !value)}
            >
              Weitere <ChevronDown className={`size-4 transition-transform ${moreOpen ? "rotate-180" : ""}`} />
            </button>
            {moreOpen ? (
              <nav id="site-more-links" className="site-more-links" aria-label="Weitere Seiten">
                {additional.map((item) => (
                  <Link key={item.to} to={item.to} onClick={() => setMoreOpen(false)}>
                    {item.label}
                  </Link>
                ))}
              </nav>
            ) : null}
          </div>
        </nav>
        <SiteSearch />
        <Link to="/server" className="btn-brand hidden sm:inline-flex">
          Beitreten
        </Link>
        <button
          type="button"
          className="ml-auto grid size-11 place-items-center rounded-md border border-line text-fg lg:hidden"
          aria-expanded={open}
          aria-label={open ? "Menü schließen" : "Menü öffnen"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open ? (
        <nav className="border-t border-line bg-bg-raised lg:hidden" aria-label="Mobile Navigation">
          <div className={`${frame} flex flex-col py-3`}>
            {primary.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="min-h-11 rounded-md px-2 py-3 text-base text-fg"
                onClick={close}
              >
                {item.label}
              </Link>
            ))}
            <details className="site-mobile-more">
              <summary>Weitere Bereiche</summary>
              <div>
                {additional.map((item) => (
                  <Link key={item.to} to={item.to} onClick={close}>
                    {item.label}
                  </Link>
                ))}
              </div>
            </details>
            <Link to="/server" className="btn-brand mt-2" onClick={close}>
              Beitreten
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}

function Footer() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const frame = path.startsWith("/team") ? "shell-staff" : "shell";
  return (
    <>
      <FooterReview />
      <footer className="relative z-20 border-t border-line bg-bg">
      <div className={`${frame} grid gap-10 py-12 md:grid-cols-4`}>
        <div className="md:col-span-2">
          <p className="display text-2xl">
            Alpen<span className="text-brand">SMP</span>
          </p>
          <p className="mt-3 max-w-sm text-sm text-muted">
            Java {SITE.ip}. Bedrock {SITE.play}, Port {SITE.bedrockPort}.
          </p>
          <p className="mt-4 text-sm text-faint">Privater, nicht-kommerzieller Minecraft-Server.</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-fg">Seiten</p>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            {[...NAV, ...MORE].map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="hover:text-brand">
                  {"footer" in item && item.footer ? item.footer : item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-fg">Community</p>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>
              <DiscordLink>Discord</DiscordLink>
            </li>
            <li className="pt-2">
              <TikTokLink />
            </li>
            <li>
              <Link to="/karte" className="hover:text-brand">
                Live-Karte
              </Link>
            </li>
            <li>
              <button type="button" className="hover:text-brand" onClick={() => window.dispatchEvent(new Event("alpen-open-ki"))}>
                AlpenKI
              </button>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className={`${frame} flex flex-col gap-2 py-4 text-xs text-faint sm:flex-row sm:justify-between`}>
          <span>© {new Date().getFullYear()} AlpenSMP</span>
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            <Link to="/impressum" className="hover:text-brand">Impressum</Link>
            <Link to="/datenschutz" className="hover:text-brand">Datenschutz</Link>
            <Link to="/nutzung" className="hover:text-brand">Nutzung</Link>
            <Link to="/erstattung" className="hover:text-brand">Erstattung</Link>
            <a href="/ki-transparenz" className="hover:text-brand">KI-Transparenz</a>
          </span>
        </div>
      </div>
    </footer>
    </>
  );
}

export function PageHero({
  kicker,
  title,
  lede,
  wide = false,
}: {
  kicker: string;
  title: ReactNode;
  lede?: string;
  wide?: boolean;
}) {
  return (
    <header className="relative overflow-hidden border-b border-line bg-bg-raised">
      <div className="glow-line" />
      <span className="hero-mote" aria-hidden="true" />
      <span className="hero-mote late" aria-hidden="true" />
      <div className={`${wide ? "shell-staff" : "shell"} py-14 md:py-16`}>
        <p className="kicker">{kicker}</p>
        <h1 className="display mt-3 max-w-3xl text-4xl text-fg md:text-5xl">{title}</h1>
        {lede ? <p className="mt-4 max-w-2xl text-lg text-muted">{lede}</p> : null}
      </div>
    </header>
  );
}

export function DiscordLink({ children = "Discord", className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <a className={`btn-discord ${className}`} href={SITE.discord} target="_blank" rel="noreferrer">
      <SocialBlobs />
      <DiscordMark />
      <span className="relative">{children}</span>
    </a>
  );
}

export function TikTokLink({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <a className={`btn-tiktok ${className}`} href={SITE.tiktok} target="_blank" rel="noreferrer">
      <SocialBlobs />
      <TikTokMark className="relative size-5" />
      <span className="relative">{children ?? `TikTok ${SITE.tiktokHandle}`}</span>
    </a>
  );
}

function SocialBlobs() {
  return (
    <>
      <span className="blob btn-blob a" />
      <span className="blob btn-blob b" />
      <span className="blob btn-blob c" />
    </>
  );
}

export function DiscordMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" fill="currentColor">
      <path d="M19.3 5.2A17 17 0 0 0 15.1 4l-.4.8a15 15 0 0 1 3.7 1.4 16 16 0 0 0-13 0A12 12 0 0 1 9.2 4.8L8.8 4a17 17 0 0 0-4.2 1.2C2.4 8.4 1.8 11.5 2 14.6A17 17 0 0 0 7.2 17l.8-1.1a11 11 0 0 1-1.3-.6l.3-.2c2.6 1.2 5.4 1.2 8 0l.3.2c-.4.2-.9.5-1.3.6l.8 1.1a17 17 0 0 0 5.2-2.4c.4-3.6-.5-6.7-2-9.4ZM9.2 13.4c-.8 0-1.5-.8-1.5-1.7s.7-1.7 1.5-1.7 1.5.8 1.5 1.7-.7 1.7-1.5 1.7Zm5.6 0c-.8 0-1.5-.8-1.5-1.7s.7-1.7 1.5-1.7 1.5.8 1.5 1.7-.7 1.7-1.5 1.7Z" />
    </svg>
  );
}

export function TikTokMark({ className = "size-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#25f4ee" d="M14.2 3.2c.5 2.3 1.8 3.9 4 4.5v2.4a6.6 6.6 0 0 1-4-1.3v6.4a5.6 5.6 0 1 1-5.6-5.6c.2 0 .5 0 .7.1v2.6a3 3 0 1 0 2.1 2.9V3.2h2.8Z" />
      <path fill="#fe2c55" d="M15 3.6c.5 2.3 1.8 3.9 4 4.5v2.4a6.6 6.6 0 0 1-4-1.3v6.4a5.6 5.6 0 1 1-5.6-5.6c.2 0 .5 0 .7.1v2.6a3 3 0 1 0 2.1 2.9V3.6H15Z" />
      <path fill="#fff" d="M14.5 3.3c.5 2.3 1.8 3.9 4 4.5v2.4a6.6 6.6 0 0 1-4-1.3v6.4a5.6 5.6 0 1 1-5.6-5.6c.2 0 .5 0 .7.1v2.6a3 3 0 1 0 2.1 2.9V3.3h2.8Z" />
    </svg>
  );
}
