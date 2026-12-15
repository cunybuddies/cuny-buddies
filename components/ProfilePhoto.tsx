"use client";

import { useCallback, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import { AVATAR_SIZE } from "@/lib/avatar";

// Crops the photo to a centered square and shrinks it to AVATAR_SIZE. Drawing
// it again also drops the file's metadata, such as where it was taken.
async function squarePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file); // throws on files the browser can't read
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE;
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  bitmap.close();
  // Older Safari can't encode WebP and returns PNG instead; JPEG is smaller.
  for (const type of ["image/webp", "image/jpeg"]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
    if (blob?.type === type) return blob;
  }
  throw new Error("This browser can't save photos.");
}

// The signed-in student's photo, on /me and in onboarding, with buttons to
// upload, change, or remove it. `onPhoto` reports whether they have one.
export default function ProfilePhoto({
  userId,
  initials,
  onPhoto,
}: {
  userId: string;
  initials: string;
  onPhoto?: (hasPhoto: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState<number>();
  const [hasPhoto, setHasPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const photoShown = useCallback(
    (shown: boolean) => {
      setHasPhoto(shown);
      onPhoto?.(shown);
    },
    [onPhoto],
  );

  async function send(init: RequestInit) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/avatar", init);
      if (res.ok) setVersion(Date.now());
      else if (res.status === 401) setError("Your session ended. Sign in again to change your photo.");
      else setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "We couldn't save your photo. Try again.");
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // picking the same file again still fires
    if (!file) return;
    let photo: Blob;
    try {
      photo = await squarePhoto(file);
    } catch {
      setError("We couldn't read that photo. Use a JPEG or PNG.");
      return;
    }
    await send({ method: "PUT", body: photo, headers: { "Content-Type": photo.type } });
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar initials={initials} size="lg" userId={userId} version={version} onPhoto={photoShown} />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={hasPhoto ? "outline" : "primary"} className="px-4 py-2" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Saving…" : hasPhoto ? "Change photo" : "Upload photo"}
          </Button>
          {hasPhoto && (
            <Button type="button" variant="outline" className="px-4 py-2" disabled={busy} onClick={() => void send({ method: "DELETE" })}>
              Remove photo
            </Button>
          )}
        </div>
        <p className="text-xs text-muted">Signed-in students can see your photo.</p>
        {error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={choose} />
      </div>
    </div>
  );
}
