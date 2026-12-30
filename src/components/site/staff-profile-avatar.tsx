import { useEffect, useState } from "react";
import { isStaffProfileAvatar } from "@/lib/alpen/staff";

export function StaffProfileAvatar({
  username,
  avatarData,
  color,
  className,
}: {
  username: string;
  avatarData?: string;
  color: string;
  className: string;
}) {
  const uploadedAvatar = isStaffProfileAvatar(avatarData) ? avatarData : "";
  const skinAvatar = /^[A-Za-z0-9_]{3,16}$/.test(username)
    ? `https://mc-heads.net/avatar/${encodeURIComponent(username)}/64`
    : "";
  const [imageSource, setImageSource] = useState(uploadedAvatar || skinAvatar);

  useEffect(() => {
    setImageSource(uploadedAvatar || skinAvatar);
  }, [skinAvatar, uploadedAvatar]);

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-bg-raised text-xs font-bold text-fg ${className}`}
      style={{ borderColor: color }}
    >
      {imageSource ? (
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
      )}
    </span>
  );
}
