import { useEffect, useId, useRef, useState } from "react";
import { isStaffProfileAvatar } from "@/lib/alpen/staff";
import { staffSkinAvatarUrl } from "@/lib/alpen/staff-consent";

export function StaffProfileAvatar({
  username,
  minecraftName,
  avatarData,
  color,
  className,
}: {
  username: string;
  minecraftName?: string;
  avatarData?: string;
  color: string;
  className: string;
}) {
  const uploadedAvatar = isStaffProfileAvatar(avatarData) ? avatarData : "";
  const skinAvatar = staffSkinAvatarUrl(minecraftName);
  const [imageSource, setImageSource] = useState(uploadedAvatar || skinAvatar);
  const [expanded, setExpanded] = useState(false);
  const dialogId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setImageSource(uploadedAvatar || skinAvatar);
  }, [skinAvatar, uploadedAvatar]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (expanded && !dialog.open) dialog.showModal();
    else if (!expanded && dialog.open) dialog.close();
  }, [expanded]);

  function avatarImage() {
    return imageSource ? (
      <img
        src={imageSource}
        alt=""
        className="size-full object-cover"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          setImageSource((current) => {
            if (uploadedAvatar && current === uploadedAvatar) return skinAvatar;
            return "";
          });
        }}
      />
    ) : (
      (username || "?").slice(0, 2).toUpperCase()
    );
  }

  return (
    <>
      <button
        type="button"
        className="grid shrink-0 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-default"
        aria-label={`Profilbild von ${username} vergrößern`}
        aria-haspopup="dialog"
        aria-controls={dialogId}
        disabled={!imageSource}
        onClick={() => setExpanded(true)}
      >
        <span
          aria-hidden="true"
          className={`grid shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-bg-raised text-xs font-bold text-fg ${className}`}
          style={{ borderColor: color }}
        >
          {avatarImage()}
        </span>
      </button>
      {imageSource ? (
        <dialog
          ref={dialogRef}
          id={dialogId}
          aria-label={`Profilbild von ${username}`}
          className="m-auto max-h-[calc(100dvh-2rem)] w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-4 text-fg shadow-2xl backdrop:bg-black/75"
          onClose={() => setExpanded(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) setExpanded(false);
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="truncate font-semibold">{username}</p>
            <button type="button" className="btn-ghost min-h-10 px-3 text-sm" onClick={() => setExpanded(false)}>
              Schließen
            </button>
          </div>
          <img
            src={imageSource}
            alt={`Profilbild von ${username}`}
            className="mx-auto max-h-[70dvh] w-full rounded-xl object-contain"
            referrerPolicy="no-referrer"
            onError={() => {
              setImageSource((current) => {
                if (uploadedAvatar && current === uploadedAvatar) return skinAvatar;
                return "";
              });
            }}
          />
        </dialog>
      ) : null}
    </>
  );
}
