import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHero, Shell } from "@/components/site/shell";
import { SiteMascot } from "@/components/site/assistant";
import { MotdNotice, SiteBanner, StatusCard } from "@/components/site/live";
import { BedrockJoinGuide } from "@/components/site/bedrock-join-guide";
import { JavaJoinGuide } from "@/components/site/java-join-guide";
import { SITE } from "@/lib/alpen/site";

export const Route = createFileRoute("/server")({
  head: () => ({
    meta: [
      { title: "Server beitreten · AlpenSMP" },
      {
        name: "description",
        content: "Java: alpensmp.net. Bedrock: play.alpensmp.net, Port 19132. Version 1.21.11 und Live-Status von AlpenSMP.",
      },
    ],
  }),
  component: ServerPage,
});

function ServerPage() {
  return (
    <Shell>
      <PageHero
        kicker="Beitreten"
        title="Bereit für dein Abenteuer?"
        lede="Java und Bedrock spielen auf derselben Welt. Die Adressen kannst du direkt kopieren."
      />
      <div className="shell grid gap-6 py-12 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-4">
          <MotdNotice />
          <SiteBanner />
          <JavaJoinGuide />
          <BedrockJoinGuide />
          <article className="card p-6">
            <h2 className="text-xl font-semibold">Team erstellen</h2>
            <p className="mt-3 text-muted">
              Lege zuerst dein Team an. Danach kannst du eine Farbe und einen Prefix wählen. Die Anleitung führt dich Schritt für Schritt durch beides.
            </p>
            <Link to="/prefix" className="btn-brand mt-5">
              Team erstellen
            </Link>
          </article>
          <article className="card p-6">
            <h2 className="text-xl font-semibold">Empfohlene Version: Minecraft {SITE.version}</h2>
            <p className="mt-3 text-muted">
              Andere Versionen können funktionieren. Minecraft 26.2+ kann aktuell Verbindungsprobleme verursachen. Der
              Server läuft auf Paper.
            </p>
            <p className="mt-3 text-muted">
              AlpenSMP ist kostenlos. Es gibt keine Pay-to-Win-Ränge und keinen Spenden-Zwang. Der Server ist privat
              und nicht-kommerziell.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/guide" className="btn-brand">
                Spieler-Guide
              </Link>
              <Link to="/features" className="btn-ghost">
                Features & Befehle
              </Link>
            </div>
          </article>
        </div>
        <StatusCard />
      </div>
      <SiteMascot home="server" bias="look" align="end" line="Java oder Bedrock – ich sag dir, wie du joinest." />
    </Shell>
  );
}
