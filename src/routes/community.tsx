import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DiscordMark, PageHero, Shell, TikTokMark } from "@/components/site/shell";
import { CommunityChannels } from "@/components/site/channels";
import { SiteMascot } from "@/components/site/assistant";
import { ReviewForm } from "@/components/site/forms";
import { ReviewCard } from "@/components/site/reviews";
import { communityShotCaption } from "@/lib/alpen/community-caption";
import { fetchReviews, fetchShots, type LiveReview, type Shot } from "@/lib/alpen/live";
import { SITE } from "@/lib/alpen/site";

export const Route = createFileRoute("/community")({
  head: () => ({
    meta: [
      { title: "Community · AlpenSMP" },
      {
        name: "description",
        content: "Discord, TikTok, freigegebene Rezensionen und Community-Shots von AlpenSMP.",
      },
    ],
  }),
  component: CommunityPage,
});

function CommunityPage() {
  const [reviews, setReviews] = useState<LiveReview[] | null>(null);
  const [shots, setShots] = useState<Shot[] | null>(null);
  const [active, setActive] = useState<Shot | null>(null);
  const averageRating = reviews?.length
    ? reviews.reduce((sum, row) => sum + row.rating, 0) / reviews.length
    : 0;
  const roundedRating = Math.round(averageRating);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  useEffect(() => {
    let stop = false;
    const load = () => {
      if (document.hidden) return;
      fetchReviews()
        .then((rows) => {
          if (!stop) setReviews(rows);
        })
        .catch(() => {
          if (!stop) setReviews([]);
        });
      fetchShots()
        .then((rows) => {
          if (!stop) setShots(rows);
        })
        .catch(() => {
          if (!stop) setShots([]);
        });
    };
    load();
    const id = window.setInterval(load, 20000);
    document.addEventListener("visibilitychange", load);
    return () => {
      stop = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  return (
    <Shell>
      <PageHero
        kicker="Community"
        title="Werde Teil davon."
        lede="Updates, Support und gemeinsame Projekte – auf Discord und TikTok. Stimmen und Shots kommen von Spielern, nicht aus der Stock-Kiste."
      />
      <div className="shell stagger grid gap-4 py-12 md:grid-cols-2">
        <a className="card-discord relative block p-6" href={SITE.discord} target="_blank" rel="noreferrer">
          <span className="blob blob-a" />
          <span className="blob blob-b" />
          <span className="blob blob-c" />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-md bg-white/15 px-3 py-2 text-sm font-bold text-white">
              <DiscordMark />
              Discord
            </span>
            <h2 className="display mt-4 text-3xl">Beitreten</h2>
            <p className="mt-2 max-w-sm text-sm text-white/80">Mitglieder, Support und Updates. Zum Spielen nicht zwingend, aber empfohlen.</p>
          </div>
        </a>
        <a className="card-tiktok relative block p-6" href={SITE.tiktok} target="_blank" rel="noreferrer">
          <span className="blob tiktok-a" />
          <span className="blob tiktok-b" />
          <span className="blob tiktok-c" />
          <div className="relative">
            <TikTokMark />
            <p className="mt-4 text-sm font-semibold tracking-wide text-white/70">TikTok</p>
            <h2 className="display mt-1 text-3xl">{SITE.tiktokHandle}</h2>
            <p className="mt-2 text-sm text-white/75">Clips, Builds und Server-Momente.</p>
          </div>
        </a>
      </div>

      <CommunityChannels />

      <SiteMascot home="community" bias="wave" line="Discord ist freiwillig. Zum Spielen reicht die IP." />

      <section className="border-y border-line bg-bg-raised py-14">
        <div className="shell">
          <p className="kicker">Galerie</p>
          <h2 className="display mt-3 text-4xl">Eure Welt. Eure Shots.</h2>
          <p className="mt-3 max-w-2xl text-muted">Keine Stock-Bilder – nur Builds von Spielern, sobald das Team sie freigibt.</p>
          {shots === null ? <p className="mt-8 text-sm text-muted">Galerie wird geladen…</p> : null}
          {shots && shots.length === 0 ? (
            <p className="mt-8 text-sm text-muted">Noch keine freigegebenen Shots. Deiner kann der nächste sein.</p>
          ) : null}
          {shots && shots.length > 0 ? (
            <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3">
              {shots.map((shot) => {
                const visibleShot = {
                  ...shot,
                  caption: communityShotCaption(shot, reviews ?? []),
                };
                return (
                  <button
                    key={`${shot.ts}-${shot.name}`}
                    type="button"
                    className="card cursor-zoom-in overflow-hidden text-left"
                    onClick={() => setActive(visibleShot)}
                  >
                    <img
                      src={shot.imageUrl}
                      alt={`Screenshot von ${shot.name}`}
                      className="aspect-square w-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                    <p className="break-words whitespace-pre-wrap px-3 py-2 text-xs text-muted">
                      <span className="block font-semibold text-fg">{shot.name}</span>
                      {visibleShot.caption ? (
                        <span className="mt-1 block">{visibleShot.caption}</span>
                      ) : null}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </section>

      <section className="shell py-14" aria-labelledby="community-reviews-title">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="kicker">Stimmen</p>
            <h2 id="community-reviews-title" className="display mt-3 text-4xl">
              Was die Community sagt
            </h2>
            <p className="mt-3 max-w-2xl text-muted">
              Echte Bewertungen von Spielern – geprüft, bevor sie hier erscheinen.
            </p>
          </div>
          {reviews && reviews.length > 0 ? (
            <div className="card flex items-center gap-4 px-5 py-4">
              <span className="display text-4xl text-fg">{averageRating.toFixed(1)}</span>
              <span>
                <span className="block text-xl leading-none text-star" aria-hidden="true">
                  {"★".repeat(roundedRating)}
                  <span className="text-faint">{"☆".repeat(5 - roundedRating)}</span>
                </span>
                <span className="mt-1 block text-sm text-muted">
                  {reviews.length} {reviews.length === 1 ? "Stimme" : "Stimmen"}
                </span>
              </span>
            </div>
          ) : null}
        </div>

        <div className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(28rem,0.9fr)]">
          <div className="order-2 xl:order-1">
            {reviews === null ? (
              <p className="text-sm text-muted" role="status">
                Freigegebene Stimmen werden geladen…
              </p>
            ) : reviews.length === 0 ? (
              <div className="card flex flex-col gap-3 p-5">
                <p className="font-semibold text-fg">Noch keine freigegebenen Stimmen</p>
                <p className="text-sm text-muted">
                  Deine Bewertung kann die erste sein. Das Team prüft jeden Beitrag vor der
                  Veröffentlichung.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {reviews.map((review) => (
                  <ReviewCard key={review.name + review.ts} review={review} />
                ))}
              </div>
            )}
          </div>

          <div id="community-review-form" className="order-1 scroll-mt-24 xl:order-2">
            <ReviewForm />
          </div>
        </div>
      </section>

      {active && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-[80] flex items-center justify-center bg-black/88 p-3 sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label="Bild groß"
            >
              <button type="button" className="absolute inset-0" aria-label="Schließen" onClick={() => setActive(null)} />
              <button
                type="button"
                className="absolute top-4 right-4 z-10 grid size-11 place-items-center rounded-full bg-white text-black"
                aria-label="Schließen"
                onClick={() => setActive(null)}
              >
                ×
              </button>
              <figure className="relative z-10 max-h-[94vh] max-w-[96vw]">
                <img src={active.imageUrl} alt={`Screenshot von ${active.name}`} className="max-h-[88vh] max-w-[96vw] rounded-lg object-contain" />
                <figcaption className="mt-3 text-center text-sm text-white">
                  {active.name}
                  {active.caption ? ` · ${active.caption}` : ""}
                </figcaption>
              </figure>
            </div>,
            document.body,
          )
        : null}
    </Shell>
  );
}
