import { Pause, Play } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { roleLabel } from "@/lib/alpen/roles";
import { SITE } from "@/lib/alpen/site";
import { parsePublicTeamRoster, type PublicTeamMember } from "@/lib/alpen/public-team";

const DEFAULT_TEAM_MEMBERS: PublicTeamMember[] = [{ minecraftName: "SwissRed", role: "owner" }];

export function HomeTeamShowcase() {
  const [paused, setPaused] = useState(false);
  const [members, setMembers] = useState(DEFAULT_TEAM_MEMBERS);
  const [rosterSynced, setRosterSynced] = useState(false);
  const [teamError, setTeamError] = useState(false);
  const [selectedMember, setSelectedMember] = useState<PublicTeamMember | null>(null);
  const dialogId = useId();
  const dialogTitleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    const loadTeam = async () => {
      try {
        const response = await fetch(`${SITE.fb}/publicTeamRoster.json`, {
          cache: "no-store",
        });
        if (!response.ok)
          throw new Error(`Teamliste konnte nicht geladen werden (${response.status}).`);
        const roster = parsePublicTeamRoster(await response.json());
        if (!active) return;
        setTeamError(false);
        setRosterSynced(roster.synced);
        if (roster.synced) {
          setMembers(roster.members);
          setSelectedMember((current) =>
            current &&
            roster.members.some((member) => member.minecraftName === current.minecraftName)
              ? current
              : null,
          );
        }
      } catch {
        if (active) setTeamError(true);
      }
    };

    void loadTeam();
    const intervalId = window.setInterval(() => void loadTeam(), 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedMember && !dialog.open) dialog.showModal();
    else if (!selectedMember && dialog.open) dialog.close();
  }, [selectedMember]);

  return (
    <section id="home-team" className="home-team-section" aria-labelledby="home-team-title">
      <div className="shell">
        <div className="home-team-heading">
          <p className="kicker">Das Team</p>
          <h2 id="home-team-title" className="display mt-3 text-3xl md:text-4xl">
            Wer AlpenSMP leitet
          </h2>
        </div>
        <div
          className={`home-team-ride${paused || selectedMember ? " is-paused" : ""}`}
          role="group"
          aria-label="Minecraft-Team-Skins auf einer Achterbahn"
        >
          <div className="home-team-stars" aria-hidden="true" />
          <div className="home-team-track" aria-hidden="true">
            <span className="home-team-track-supports" />
          </div>
          {members.map((member) => (
            <button
              key={member.minecraftName}
              type="button"
              className="home-team-cart"
              aria-label={`Profil von ${member.minecraftName}, ${roleLabel(member.role)}, anzeigen`}
              aria-haspopup="dialog"
              aria-controls={dialogId}
              onClick={() => setSelectedMember(member)}
            >
              <img
                className="home-team-skin"
                src={`https://mc-heads.net/body/${encodeURIComponent(member.minecraftName)}/128`}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(event) => {
                  event.currentTarget.hidden = true;
                }}
              />
              <div className="home-team-nameplate">
                <span>{member.minecraftName}</span>
                <small>{roleLabel(member.role)}</small>
              </div>
            </button>
          ))}
          <button
            type="button"
            className="home-team-motion-toggle"
            aria-label={paused ? "Teamfahrt abspielen" : "Teamfahrt pausieren"}
            aria-pressed={paused}
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? (
              <Play className="size-4" aria-hidden="true" />
            ) : (
              <Pause className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
        <p className="mt-3 min-h-5 text-sm text-muted" role="status" aria-live="polite">
          {teamError
            ? "Live-Teamdaten konnten nicht geladen werden. Die angezeigte Liste ist möglicherweise nicht aktuell."
            : rosterSynced
              ? members.length
                ? "Neue aktive Teammitglieder erscheinen automatisch, sobald ihr verifizierter Minecraft-Name im Staff-Profil gespeichert ist."
                : "Zurzeit sind keine Teamprofile mit bestätigtem Minecraft-Namen freigegeben."
              : "Die Live-Synchronisierung wird beim nächsten Teamabgleich durch den Owner initialisiert."}
        </p>
      </div>
      {selectedMember ? (
        <dialog
          ref={dialogRef}
          id={dialogId}
          aria-labelledby={dialogTitleId}
          className="m-auto max-h-[calc(100dvh-2rem)] w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-5 text-fg shadow-2xl backdrop:bg-black/75"
          onClose={() => setSelectedMember(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedMember(null);
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="kicker">{roleLabel(selectedMember.role)}</p>
              <h3 id={dialogTitleId} className="mt-1 text-xl font-semibold">
                {selectedMember.minecraftName}
              </h3>
            </div>
            <button
              type="button"
              className="btn-ghost min-h-10 px-3 text-sm"
              onClick={() => setSelectedMember(null)}
            >
              Schließen
            </button>
          </div>
          <img
            src={`https://mc-heads.net/body/${encodeURIComponent(selectedMember.minecraftName)}/256`}
            alt={`Minecraft-Skin von ${selectedMember.minecraftName}`}
            className="mx-auto max-h-[55dvh] w-full max-w-[15rem] object-contain"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        </dialog>
      ) : null}
    </section>
  );
}
