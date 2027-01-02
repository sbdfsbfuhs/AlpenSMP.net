import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { roleLabel } from "@/lib/alpen/roles";
import { SITE } from "@/lib/alpen/site";
import { parsePublicTeamRoster, type PublicTeamMember } from "@/lib/alpen/public-team";
import type { RideFace, TeamRide } from "./team-ride/engine";
import "./team-ride/team-ride.css";

// Keep the last published public roster visible while the live Firebase sync loads.
const DEFAULT_TEAM_MEMBERS: PublicTeamMember[] = [
  { minecraftName: "SwissRed", role: "owner" },
  { minecraftName: "YB_FOREVER", role: "admin" },
  { minecraftName: "lazywKira", role: "helper" },
  { minecraftName: "Reaxsis", role: "supporter" },
  { minecraftName: "Epicleon333333", role: "buildmanager" },
  { minecraftName: "Bexy_1", role: "builder" },
  { minecraftName: "emy9774", role: "builder" },
  { minecraftName: "kruemel112", role: "builder" },
];
const ROSTER_REFRESH_MS = 30_000;

export function HomeTeamShowcase() {
  const [members, setMembers] = useState(DEFAULT_TEAM_MEMBERS);
  const [rosterSynced, setRosterSynced] = useState(true);
  const [teamError, setTeamError] = useState(false);
  const [paused, setPaused] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [faces, setFaces] = useState<Record<string, RideFace>>({});
  const [sceneState, setSceneState] = useState<"loading" | "ready" | "failed">("loading");
  const hostRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const rideRef = useRef<TeamRide | null>(null);

  // Team aus dem Backend, laufend aktualisiert
  useEffect(() => {
    let active = true;
    const loadTeam = async () => {
      try {
        const response = await fetch(`${SITE.fb}/publicTeamRoster.json`, { cache: "no-store" });
        if (!response.ok)
          throw new Error(`Teamliste konnte nicht geladen werden (${response.status}).`);
        const roster = parsePublicTeamRoster(await response.json());
        if (!active) return;
        setTeamError(false);
        setRosterSynced(roster.synced);
        if (roster.synced) setMembers(roster.members);
      } catch {
        if (active) setTeamError(true);
      }
    };
    void loadTeam();
    const intervalId = window.setInterval(() => void loadTeam(), ROSTER_REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  // 3D-Szene erst laden, wenn der Bereich in die Nähe kommt
  useEffect(() => {
    const host = hostRef.current;
    const tag = tagRef.current;
    if (!host || !tag) return;
    let active = true;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) setPaused(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        void import("./team-ride/engine")
          .then(({ createTeamRide }) => {
            if (!active) return;
            rideRef.current = createTeamRide({
              host,
              tag,
              paused: reduced,
              onSelect: setSelected,
              onFaces: setFaces,
            });
            void rideRef.current.ready
              .then(() => {
                if (!active) return;
                if (rideRef.current?.isSoftware) setPaused(true);
                setSceneState("ready");
              })
              .catch((error: unknown) => {
                if (!active) return;
                console.error("Team-Achterbahn konnte nicht vorbereitet werden:", error);
                setSceneState("failed");
              });
          })
          .catch((error: unknown) => {
            console.error("Team-Achterbahn konnte nicht gestartet werden:", error);
            if (active) setSceneState("failed");
          });
      },
      { rootMargin: "200px" },
    );
    observer.observe(host);
    return () => {
      active = false;
      observer.disconnect();
      rideRef.current?.dispose();
      rideRef.current = null;
    };
  }, []);

  // Team an die Szene geben. Der Intervall erkennt gewechselte Skins, auch ohne Änderung im Team.
  useEffect(() => {
    if (sceneState !== "ready") return;
    let active = true;
    const update = () =>
      void rideRef.current
        ?.setTeam(
          members.map((member) => ({ name: member.minecraftName, role: roleLabel(member.role) })),
        )
        .catch((error: unknown) => {
          if (!active) return;
          console.error("Team-Achterbahn konnte die Teamdaten nicht laden.", error);
          rideRef.current?.dispose();
          rideRef.current = null;
          setSceneState("failed");
        });
    update();
    const intervalId = window.setInterval(update, 60_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [members, sceneState]);

  useEffect(() => rideRef.current?.setPaused(paused), [paused, sceneState]);

  const choose = useCallback((name: string | null) => {
    setSelected(name);
    rideRef.current?.select(name);
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") choose(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, choose]);

  return (
    <section id="home-team" className="team-ride" aria-labelledby="home-team-title">
      <div className="team-ride-stage" ref={hostRef}>
        <div className="team-ride-heading">
          <p className="kicker">Das Team</p>
          <h2 id="home-team-title" className="display mt-3 text-3xl md:text-5xl">
            Wer AlpenSMP leitet
          </h2>
          {sceneState === "failed" ? (
            <p className="team-ride-hint">Die 3D-Ansicht läuft in diesem Browser leider nicht.</p>
          ) : (
            <p className="team-ride-hint">
              <span className="team-ride-mouse">
                Fahr mit der Maus über jemanden, dann siehst du, wer es ist.
              </span>
              <span className="team-ride-touch">Tipp jemanden an, dann siehst du, wer es ist.</span>
            </p>
          )}
        </div>
        <div className="team-ride-tag" ref={tagRef} aria-hidden="true">
          <b />
          <i />
        </div>
        {sceneState === "ready" ? (
          <button
            type="button"
            className="team-ride-toggle"
            aria-label={paused ? "Teamfahrt abspielen" : "Teamfahrt pausieren"}
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? (
              <Play className="size-4" aria-hidden="true" />
            ) : (
              <Pause className="size-4" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>
      <div className="shell team-ride-below">
        <ul className="team-ride-crew" aria-label="Alle im Team">
          {members.map((member) => {
            const name = member.minecraftName;
            const face = faces[name];
            return (
              <li key={name}>
                <button
                  type="button"
                  aria-pressed={selected === name}
                  onClick={() => choose(selected === name ? null : name)}
                  onMouseEnter={() => rideRef.current?.highlight(name)}
                  onMouseLeave={() => rideRef.current?.highlight(null)}
                >
                  {face ? (
                    <img src={face.face} alt="" width={34} height={34} />
                  ) : (
                    <span className="team-ride-noface" aria-hidden="true" />
                  )}
                  <span>
                    {name}
                    <small>
                      {roleLabel(member.role)}
                      {face?.failed ? " · Skin nicht geladen" : ""}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 min-h-5 text-sm text-muted" role="status" aria-live="polite">
          {teamError
            ? "Live-Teamdaten konnten nicht geladen werden. Die angezeigte Liste ist möglicherweise nicht aktuell."
            : rosterSynced
              ? members.length
                ? ""
                : "Zurzeit sind keine Teamprofile mit bestätigtem Minecraft-Namen freigegeben."
              : "Die Live-Synchronisierung wird beim nächsten Teamabgleich durch den Owner initialisiert."}
        </p>
      </div>
    </section>
  );
}
