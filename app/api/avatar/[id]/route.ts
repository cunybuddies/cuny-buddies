import { connection } from "next/server";
import { currentUserId } from "@/lib/auth";
import { avatarVersion, getAvatar } from "@/lib/db/avatars";

// The browser checks with the server each time (no-cache), and gets a short
// 304 when its copy is current, so a changed photo shows up at once.
const CACHE = "private, no-cache";

// A student's photo, for signed-in students only. 404 when they have none.
export async function GET(request: Request, ctx: RouteContext<"/api/avatar/[id]">) {
  await connection();
  if (!(await currentUserId())) {
    return Response.json({ error: "Sign in to see photos." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const { id } = await ctx.params;

  const version = await avatarVersion(id);
  if (!version) return new Response(null, { status: 404, headers: { "Cache-Control": CACHE } });
  const etag = `"${version.getTime()}"`;
  if (request.headers.get("If-None-Match") === etag) {
    return new Response(null, { status: 304, headers: { "Cache-Control": CACHE, ETag: etag } });
  }

  const avatar = await getAvatar(id);
  if (!avatar) return new Response(null, { status: 404, headers: { "Cache-Control": CACHE } });
  return new Response(avatar.bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": avatar.contentType,
      "Cache-Control": CACHE,
      ETag: `"${avatar.updatedAt.getTime()}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
