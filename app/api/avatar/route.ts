import { currentUserId } from "@/lib/auth";
import { MAX_AVATAR_BYTES, imageType } from "@/lib/avatar";
import { deleteAvatar, saveAvatar } from "@/lib/db/avatars";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// PUT: the signed-in student's photo as the raw request body. DELETE: remove it.
export async function PUT(request: Request) {
  const userId = await currentUserId();
  if (!userId) return json({ error: "Sign in to change your photo." }, 401);

  const bytes = await readLimited(request, MAX_AVATAR_BYTES);
  if (!bytes) return json({ error: "Photo is too large." }, 413);
  const type = imageType(bytes);
  if (!type) return json({ error: "Use a JPEG, PNG, or WebP photo." }, 415);

  await saveAvatar(userId, type, bytes);
  return json({ ok: true });
}

export async function DELETE() {
  const userId = await currentUserId();
  if (!userId) return json({ error: "Sign in to change your photo." }, 401);
  await deleteAvatar(userId);
  return json({ ok: true });
}

// The body's bytes, or null once it passes `max`. Stops reading there instead
// of buffering an oversized request.
async function readLimited(request: Request, max: number): Promise<Uint8Array | null> {
  if (Number(request.headers.get("content-length") ?? 0) > max) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return bytes;
}
