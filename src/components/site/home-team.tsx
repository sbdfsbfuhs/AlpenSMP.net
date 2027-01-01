import { Pause, Play } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

const TEAM_MEMBERS = [{ minecraftName: "SwissRed", role: "Owner" }] as const;

export function HomeTeamShowcase() {
  const [paused, setPaused] = useState(false);
  const [selectedMember, setSelectedMember] = useState<(typeof TEAM_MEMBERS)[number] | null>(null);
  const dialogId = useId();
  const dialogTitleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedMember && !dialog.open) dialog.showModal();
    else if (!selectedMember && dialog.open) dialog.close();
  }, [selectedMember]);

  return (
    <section className="home-team-section" aria-labelledby="home-team-title">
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
          aria-label="Minecraft-Skin von SwissRed auf einer Achterbahn"
        >
          <div className="home-team-stars" aria-hidden="true" />
          <div className="home-team-track" aria-hidden="true">
            <span className="home-team-track-supports" />
          </div>
          {TEAM_MEMBERS.map((member) => (
            <button
              key={member.minecraftName}
              type="button"
              className="home-team-cart"
              aria-label={`Profil von ${member.minecraftName} anzeigen`}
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
                <small>{member.role}</small>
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
              <p className="kicker">{selectedMember.role}</p>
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
