"use client";

import { useEffect, useRef, useState } from "react";

type Size = "sm" | "md" | "lg";

const sizes: Record<Size, string> = {
  sm: "h-10 w-10 text-sm",
  md: "h-16 w-16 text-xl",
  lg: "h-24 w-24 text-3xl",
};

// Initials, covered by the student's photo when `userId` is given and they
// have one. A missing photo (404) leaves the initials. `version` changes the
// URL so a just-changed photo reloads. `onPhoto` reports whether a photo shows.
export default function Avatar({
  initials,
  size = "md",
  userId,
  version,
  onPhoto,
}: {
  initials: string;
  size?: Size;
  userId?: string;
  version?: number;
  onPhoto?: (shown: boolean) => void;
}) {
  const src = userId
    ? `/api/avatar/${encodeURIComponent(userId)}${version ? `?v=${version}` : ""}`
    : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const img = useRef<HTMLImageElement>(null);

  // The photo can load or fail before React attaches its handlers, during hydration.
  useEffect(() => {
    const el = img.current;
    if (!el?.complete) return;
    if (el.naturalWidth === 0) setFailedSrc(el.getAttribute("src"));
    onPhoto?.(el.naturalWidth > 0);
  }, [src, onPhoto]);

  return (
    <div
      className={`${sizes[size]} relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft font-semibold text-brand-soft-fg`}
      aria-hidden
    >
      {initials}
      {src && failedSrc !== src && (
        // eslint-disable-next-line @next/next/no-img-element -- served by our API, already 256px
        <img
          ref={img}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => onPhoto?.(true)}
          onError={() => {
            setFailedSrc(src);
            onPhoto?.(false);
          }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </div>
  );
}
