import "server-only";

import type { z } from "zod";

export function chatJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

const MAX_BODY_SIZE = 16_000;

export async function parseChatBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return chatJson({ error: "Send the request as JSON." }, 415);
  }
  if (Number(request.headers.get("content-length")) > MAX_BODY_SIZE) {
    return chatJson({ error: "Request is too large." }, 413);
  }
  const body = await request.text();
  if (new TextEncoder().encode(body).length > MAX_BODY_SIZE) {
    return chatJson({ error: "Request is too large." }, 413);
  }
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return chatJson({ error: "Invalid JSON." }, 400);
  }
  const parsed = schema.safeParse(data);
  return parsed.success ? parsed.data : chatJson({ error: "Invalid chat request." }, 400);
}
