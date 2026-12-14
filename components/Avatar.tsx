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
// URL so a just-changed photo reloads.
export default function Avatar({
  initials,
  size = "md",
  userId,
  version,
}: {
  initials: string;
  size?: Size;
  userId?: string;
  version?: number;
}) {
  const src = userId
    ? `/api/avatar/${encodeURIComponent(userId)}${version ? `?v=${version}` : ""}`
    : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const img = useRef<HTMLImageElement>(null);

  // The photo can fail before React attaches onError, during hydration.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setFailedSrc(el.getAttribute("src"));
  }, [src]);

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
          onError={() => setFailedSrc(src)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </div>
  );
}
