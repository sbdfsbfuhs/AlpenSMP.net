import { useEffect, useState } from "react";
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
